import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { isManager, requireRole } from "../../middlewares/auth.js";
import { notifySafely } from "../notifications/notifications.service.js";
import { cadenceStartSchema } from "../playbook/playbook.schemas.js";
import { createHandoffNotes } from "../playbook/playbook.service.js";
import { endCadence, startCadence } from "./cadence.js";
import { toCsv } from "./export.js";
import { describeChanges, diffLeadFields, isPostponement } from "./field-history.js";
import { leadDetailInclude, leadListInclude, serializeLead, userSummarySelect } from "./leads.include.js";
import {
	agreementSchema,
	bulkActionSchema,
	cadenceReplySchema,
	commissionSchema,
	internalReferrerSchema,
	kindSchema,
	leadBodySchema,
	leadListQuerySchema,
	leadUpdateSchema,
	loseSchema,
	nurtureSchema,
	participantSchema,
	partnersQuerySchema,
	stageMoveSchema,
	transferSchema,
	winSchema,
	wonDateSchema,
} from "./leads.schemas.js";
import { markAsLost, markAsNurturing, markAsWon, moveStage, reopen, setWonDate } from "./leads.service.js";

export const leadsRouter = Router();

const PARTICIPANT_ROLE_LABELS: Record<string, string> = {
	SDR: "SDR",
	CLOSER: "Closer",
	ONBOARDING: "Onboarding",
	TECHNICAL: "Técnico",
	OBSERVER: "Acompanhando",
};

function leadIdParam(value: string | undefined) {
	const id = Number(value);
	if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "Id de lead inválido");
	return id;
}

async function loadLead(id: number) {
	const lead = await prisma.lead.findUnique({ where: { id }, include: leadListInclude });
	if (!lead) throw notFound("Lead");
	return serializeLead(lead);
}

/** Filtros da lista de leads (a mesma busca serve para a tela e para a exportação). */
function listWhere(q: ReturnType<typeof leadListQuerySchema.parse>, userId: string) {
	const where: Prisma.LeadWhereInput = {};
	if (q.archived === "true") where.archivedAt = { not: null };

	if (q.status !== "ALL") where.status = q.status;
	if (q.kind !== "ALL") where.kind = q.kind;
	if (q.referredById) where.referredById = q.referredById;
	if (q.stage) where.stage = q.stage;
	if (q.source) where.source = q.source;
	if (q.channel) where.channel = q.channel;
	if (q.temperature) where.temperature = q.temperature;
	if (q.campaignId) where.campaignId = q.campaignId;
	if (q.ids) where.id = { in: q.ids };
	if (q.ownerId === "none") where.ownerId = null;
	else if (q.ownerId) where.ownerId = q.ownerId;
	if (q.mine === "true") {
		where.OR = [{ ownerId: userId }, { participants: { some: { userId } } }];
	}
	if (q.search) {
		const contains = { contains: q.search, mode: "insensitive" as const };
		const searchOr: Prisma.LeadWhereInput[] = [
			{ name: contains },
			{ email: contains },
			{ companyName: contains },
			{ phone: contains },
		];
		if (/^\d+$/.test(q.search)) searchOr.push({ id: Number(q.search) });
		where.AND = [{ OR: searchOr }];
	}
	return where;
}

leadsRouter.get("/", async (req, res) => {
	const q = parse(leadListQuerySchema, req.query);
	const where = listWhere(q, req.user.id);

	const [items, count] = await prisma.$transaction([
		prisma.lead.findMany({
			where,
			include: leadListInclude,
			orderBy: { [q.orderByColumn]: q.orderByAsc === "true" ? "asc" : "desc" },
			skip: q.skip,
			take: q.take,
		}),
		prisma.lead.count({ where }),
	]);

	return ok(res, items.map(serializeLead), count);
});

// Exporta a lista filtrada em planilha (CSV com ; e acentos, abre direto no Excel)
leadsRouter.get("/export", async (req, res) => {
	const q = parse(leadListQuerySchema, req.query);
	const leads = await prisma.lead.findMany({
		where: listWhere(q, req.user.id),
		include: {
			owner: { select: { name: true } },
			campaign: { select: { name: true } },
			referredBy: { select: { name: true, companyName: true } },
		},
		orderBy: { [q.orderByColumn]: q.orderByAsc === "true" ? "asc" : "desc" },
		take: 5000,
	});
	const csv = toCsv(leads);
	const date = new Date().toISOString().slice(0, 10);
	res.setHeader("Content-Type", "text/csv; charset=utf-8");
	res.setHeader("Content-Disposition", `attachment; filename="leads-${date}.csv"`);
	return res.send(csv);
});

leadsRouter.get("/sources", async (_req, res) => {
	const rows = await prisma.lead.groupBy({ by: ["source"], _count: { _all: true }, orderBy: { source: "asc" } });
	return ok(
		res,
		rows.map((r) => ({ source: r.source, count: r._count._all })),
	);
});

/** Só um parceiro pode constar como "indicado por". */
async function assertPartner(referredById: number | null | undefined, leadId?: number) {
	if (!referredById) return;
	if (referredById === leadId) throw new HttpError(400, "Um lead não pode indicar a si mesmo");
	const partner = await prisma.lead.findUnique({ where: { id: referredById }, select: { kind: true } });
	if (partner?.kind !== "PARTNER") throw new HttpError(400, 'Selecione um parceiro válido em "Indicado por"');
}

/** Indicação interna: a pessoa da LocX precisa existir. */
async function assertInternalReferrer(internalReferrerId: string | null | undefined) {
	if (!internalReferrerId) return;
	const referrer = await prisma.internalReferrer.findUnique({
		where: { id: internalReferrerId },
		select: { id: true },
	});
	if (!referrer) throw new HttpError(400, 'Selecione uma pessoa válida em "Indicado por (pessoa da LocX)"');
}

/** Responsável padrão de um lead novo indicado: o do parceiro e, sem ele, o da indicação interna. */
async function defaultReferralOwner(referredById?: number | null, internalReferrerId?: string | null) {
	const [partner, internal] = await Promise.all([
		referredById
			? prisma.lead.findUnique({
					where: { id: referredById },
					select: { referralDefaultOwner: { select: { id: true, active: true } } },
				})
			: null,
		internalReferrerId
			? prisma.internalReferrer.findUnique({
					where: { id: internalReferrerId },
					select: { defaultOwner: { select: { id: true, active: true } } },
				})
			: null,
	]);
	const owner = [partner?.referralDefaultOwner, internal?.defaultOwner].find((u) => u?.active);
	return owner?.id;
}

async function assertActiveUser(userId: string | null | undefined) {
	if (!userId) return;
	const user = await prisma.user.findUnique({ where: { id: userId }, select: { active: true } });
	if (!user?.active) throw new HttpError(400, "Responsável inválido");
}

const sumAmount = (rows: { commissionAmount: Prisma.Decimal | null }[]) =>
	rows.reduce((acc, r) => acc + Number(r.commissionAmount ?? 0), 0);

// Parceiros com o acordo e o resultado das indicações
leadsRouter.get("/partners", async (req, res) => {
	const { paidFrom } = parse(partnersQuerySchema, req.query);
	const [partners, referrals] = await Promise.all([
		prisma.lead.findMany({
			where: { kind: "PARTNER" },
			include: { owner: { select: userSummarySelect }, referralDefaultOwner: { select: userSummarySelect } },
			orderBy: [{ companyName: "asc" }, { name: "asc" }],
		}),
		prisma.lead.findMany({
			where: { referredById: { not: null } },
			select: {
				referredById: true,
				status: true,
				estimatedValue: true,
				createdAt: true,
				commissionAmount: true,
				commissionStatus: true,
				commissionPaidAt: true,
			},
		}),
	]);
	return ok(
		res,
		partners.map((partner) => {
			const mine = referrals.filter((r) => r.referredById === partner.id);
			const won = mine.filter((r) => r.status === "WON");
			const paid = mine.filter(
				(r) => r.commissionStatus === "PAID" && (!paidFrom || (r.commissionPaidAt && r.commissionPaidAt >= paidFrom)),
			);
			return {
				id: partner.id,
				name: partner.name,
				companyName: partner.companyName,
				email: partner.email,
				phone: partner.phone,
				owner: partner.owner,
				createdAt: partner.createdAt,
				agreementType: partner.agreementType,
				discountType: partner.discountType,
				discountValue: partner.discountValue === null ? null : Number(partner.discountValue),
				discountMonths: partner.discountMonths,
				commissionType: partner.commissionType,
				commissionValue: partner.commissionValue === null ? null : Number(partner.commissionValue),
				commissionMonths: partner.commissionMonths,
				referralDefaultOwner: partner.referralDefaultOwner,
				stats: {
					pendingAmount: sumAmount(mine.filter((r) => r.status === "WON" && r.commissionStatus === "PENDING")),
					pendingCount: mine.filter((r) => r.status === "WON" && r.commissionStatus === "PENDING").length,
					paidAmount: sumAmount(paid),
					referrals: mine.length,
					open: mine.filter((r) => r.status === "OPEN").length,
					won: won.length,
					lost: mine.filter((r) => r.status === "LOST").length,
					wonValue: won.reduce((acc, r) => acc + Number(r.estimatedValue ?? 0), 0),
					lastReferralAt: mine.reduce<Date | null>((acc, r) => (!acc || r.createdAt > acc ? r.createdAt : acc), null),
				},
			};
		}),
		partners.length,
	);
});

/** A campanha precisa existir na lista mantida pela gestão. */
async function assertCampaign(campaignId: number | null | undefined) {
	if (!campaignId) return;
	const campaign = await prisma.campaign.findUnique({ where: { id: campaignId }, select: { id: true } });
	if (!campaign) throw new HttpError(400, "Selecione uma campanha válida");
}

// Pessoas da LocX que indicam clientes sem acordo de parceria (indicação interna)
leadsRouter.get("/internal-referrers", async (_req, res) => {
	const referrers = await prisma.internalReferrer.findMany({
		include: { defaultOwner: { select: userSummarySelect }, _count: { select: { leads: true } } },
		orderBy: { name: "asc" },
	});
	return ok(
		res,
		referrers.map(({ _count, ...r }) => ({ ...r, referrals: _count.leads })),
		referrers.length,
	);
});

leadsRouter.post("/internal-referrers", async (req, res) => {
	if (!isManager(req.user)) throw new HttpError(403, "Você não tem permissão para realizar esta ação.");
	const body = parse(internalReferrerSchema, req.body);
	await assertActiveUser(body.defaultOwnerId);
	const created = await prisma.internalReferrer.create({ data: body });
	return ok(res, created, undefined, 201);
});

leadsRouter.patch("/internal-referrers/:referrerId", async (req, res) => {
	if (!isManager(req.user)) throw new HttpError(403, "Você não tem permissão para realizar esta ação.");
	const body = parse(internalReferrerSchema.partial(), req.body);
	await assertActiveUser(body.defaultOwnerId);
	const updated = await prisma.internalReferrer.update({ where: { id: req.params.referrerId }, data: body });
	return ok(res, updated);
});

leadsRouter.post("/", async (req, res) => {
	const body = parse(leadBodySchema, req.body);
	await Promise.all([
		assertPartner(body.referredById),
		assertInternalReferrer(body.internalReferrerId),
		assertCampaign(body.campaignId),
	]);
	// Sem responsável informado, a indicação entra com o responsável padrão do parceiro ou do indicador
	const ownerId =
		body.ownerId === undefined
			? ((await defaultReferralOwner(body.referredById, body.internalReferrerId)) ?? req.user.id)
			: body.ownerId;
	const stage = body.stage ?? "NEW";
	const lead = await prisma.$transaction(async (tx) => {
		const created = await tx.lead.create({
			data: { ...body, ownerId, stage, source: body.source || "Manual", tags: body.tags ?? [] },
		});
		await tx.stageEvent.create({ data: { leadId: created.id, toStage: stage, toStatus: "OPEN", userId: req.user.id } });
		await tx.activity.create({
			data: { leadId: created.id, type: "SYSTEM", title: "Lead cadastrado manualmente", authorId: req.user.id },
		});
		return created;
	});
	notifySafely([lead.ownerId], {
		type: "LEAD_ASSIGNED",
		title: `Novo lead para você: ${lead.companyName ?? lead.name}`,
		body: `${req.user.name} cadastrou o lead e deixou com você.`,
		leadId: lead.id,
		actorId: req.user.id,
	});
	return ok(res, await loadLead(lead.id), undefined, 201);
});

// Ações em lote na lista de leads
leadsRouter.post("/bulk", async (req, res) => {
	const body = parse(bulkActionSchema, req.body);
	const ids = [...new Set(body.ids)];
	const leads = await prisma.lead.findMany({
		where: { id: { in: ids } },
		select: { id: true, ownerId: true, tags: true, campaignId: true, owner: { select: { name: true } } },
	});
	const found = leads.map((l) => l.id);
	let updated = 0;

	if (body.action === "transfer") {
		const newOwner = await prisma.user.findUnique({
			where: { id: body.ownerId },
			select: { name: true, active: true },
		});
		if (!newOwner?.active) throw new HttpError(400, "Responsável inválido");
		const targets = leads.filter((l) => l.ownerId !== body.ownerId).map((l) => l.id);
		if (targets.length > 0) {
			await prisma.$transaction([
				prisma.lead.updateMany({ where: { id: { in: targets } }, data: { ownerId: body.ownerId } }),
				prisma.leadParticipant.deleteMany({ where: { leadId: { in: targets }, userId: body.ownerId } }),
				prisma.activity.updateMany({
					where: { leadId: { in: targets }, cadenceDay: { not: null }, completedAt: null },
					data: { assigneeId: body.ownerId },
				}),
				prisma.activity.createMany({
					data: targets.map((leadId) => ({
						leadId,
						type: "SYSTEM" as const,
						title: `Responsável alterado para ${newOwner.name}`,
						authorId: req.user.id,
					})),
				}),
			]);
			// Passagem de bastão: resumo padronizado em cada lead transferido
			await createHandoffNotes(
				prisma,
				leads.filter((l) => targets.includes(l.id)).map((l) => ({ id: l.id, fromName: l.owner?.name ?? null })),
				newOwner.name,
				req.user.id,
			);
			notifySafely([body.ownerId], {
				type: "LEAD_ASSIGNED",
				title: targets.length === 1 ? "1 lead transferido para você" : `${targets.length} leads transferidos para você`,
				body: `${req.user.name} passou ${targets.length === 1 ? "este lead" : "estes leads"} para você.`,
				leadId: targets.length === 1 ? targets[0] : null,
				actorId: req.user.id,
			});
		}
		updated = targets.length;
	}

	if (body.action === "addTag") {
		const targets = leads.filter((l) => !l.tags.includes(body.tag) && l.tags.length < 20).map((l) => l.id);
		if (targets.length > 0) {
			await prisma.lead.updateMany({ where: { id: { in: targets } }, data: { tags: { push: body.tag } } });
		}
		updated = targets.length;
	}

	if (body.action === "startCadence") {
		// Lead que não pode entrar (fechado, parceiro ou já em cadência) é pulado sem travar os demais
		for (const leadId of found) {
			try {
				await prisma.$transaction((tx) => startCadence(tx, leadId, req.user.id));
				updated++;
			} catch (error) {
				if (!(error instanceof HttpError)) throw error;
			}
		}
	}

	if (body.action === "setCampaign") {
		await assertCampaign(body.campaignId);
		const targets = leads.filter((l) => l.campaignId !== body.campaignId).map((l) => l.id);
		if (targets.length > 0) {
			await prisma.lead.updateMany({ where: { id: { in: targets } }, data: { campaignId: body.campaignId } });
		}
		updated = targets.length;
	}

	if (body.action === "nurture") {
		// Lead ganho ou já em nutrição é pulado sem travar os demais
		for (const leadId of found) {
			try {
				await markAsNurturing(leadId, { resumeAt: body.resumeAt, note: body.note }, req.user.id);
				updated++;
			} catch (error) {
				if (!(error instanceof HttpError)) throw error;
			}
		}
	}

	return ok(res, { updated, skipped: ids.length - updated });
});

leadsRouter.get("/:id", async (req, res) => {
	const id = leadIdParam(req.params.id);
	const lead = await prisma.lead.findUnique({ where: { id }, include: leadDetailInclude });
	if (!lead) throw notFound("Lead");
	return ok(res, serializeLead(lead));
});

leadsRouter.patch("/:id", async (req, res) => {
	const id = leadIdParam(req.params.id);
	const body = parse(leadUpdateSchema, req.body);
	const { stage, ...data } = body;
	await Promise.all([
		assertPartner(data.referredById, id),
		assertInternalReferrer(data.internalReferrerId),
		assertCampaign(data.campaignId),
	]);
	const before = await prisma.lead.findUnique({ where: { id } });
	if (!before) throw notFound("Lead");
	if (stage) await moveStage(id, stage, req.user.id, { enforceGates: true });

	const changes = diffLeadFields(before as unknown as Record<string, unknown>, data, await changeNames(before, data));
	const postponed = isPostponement(before.expectedCloseMonth, data.expectedCloseMonth);
	await prisma.$transaction(async (tx) => {
		await tx.lead.update({
			where: { id },
			data: { ...data, ...(postponed ? { expectedCloseChanges: { increment: 1 } } : {}) },
		});
		if (changes.length > 0) {
			const { title, body: text } = describeChanges(changes);
			await tx.activity.create({
				data: { leadId: id, type: "SYSTEM", title, body: text, authorId: req.user.id, metadata: { changes } },
			});
		}
	});
	if (data.ownerId && before.ownerId !== data.ownerId) {
		const [oldOwner, newOwner] = await Promise.all([
			before.ownerId ? prisma.user.findUnique({ where: { id: before.ownerId }, select: { name: true } }) : null,
			prisma.user.findUnique({ where: { id: data.ownerId }, select: { name: true } }),
		]);
		if (newOwner) {
			await createHandoffNotes(prisma, [{ id, fromName: oldOwner?.name ?? null }], newOwner.name, req.user.id);
		}
	}
	return ok(res, await loadLead(id));
});

/** Nomes dos ids que mudaram (responsável, campanha, parceiro, indicação interna), para o histórico. */
async function changeNames(
	before: {
		ownerId: string | null;
		campaignId: number | null;
		referredById: number | null;
		internalReferrerId: string | null;
	},
	data: {
		ownerId?: string | null;
		campaignId?: number | null;
		referredById?: number | null;
		internalReferrerId?: string | null;
	},
) {
	const ids = <T>(a: T | null | undefined, b: T | null | undefined) =>
		[a, b].filter((v): v is T => v !== null && v !== undefined);
	const userIds = data.ownerId !== undefined ? ids(before.ownerId, data.ownerId) : [];
	const campaignIds = data.campaignId !== undefined ? ids(before.campaignId, data.campaignId) : [];
	const partnerIds = data.referredById !== undefined ? ids(before.referredById, data.referredById) : [];
	const referrerIds =
		data.internalReferrerId !== undefined ? ids(before.internalReferrerId, data.internalReferrerId) : [];
	const [users, campaigns, partners, referrers] = await Promise.all([
		userIds.length ? prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } }) : [],
		campaignIds.length
			? prisma.campaign.findMany({ where: { id: { in: campaignIds } }, select: { id: true, name: true } })
			: [],
		partnerIds.length
			? prisma.lead.findMany({
					where: { id: { in: partnerIds }, archivedAt: undefined },
					select: { id: true, name: true, companyName: true },
				})
			: [],
		referrerIds.length
			? prisma.internalReferrer.findMany({ where: { id: { in: referrerIds } }, select: { id: true, name: true } })
			: [],
	]);
	return {
		ownerId: new Map(users.map((u) => [u.id, u.name])),
		campaignId: new Map(campaigns.map((c) => [String(c.id), c.name])),
		referredById: new Map(partners.map((p) => [String(p.id), p.companyName ?? p.name])),
		internalReferrerId: new Map(referrers.map((r) => [r.id, r.name])),
	};
}

// Arquivar (no lugar de apagar): some das listas e painéis, com histórico preservado
leadsRouter.delete("/:id", async (req, res) => {
	if (!isManager(req.user)) throw new HttpError(403, "Você não tem permissão para realizar esta ação.");
	const id = leadIdParam(req.params.id);
	const lead = await prisma.lead.findUnique({ where: { id }, select: { archivedAt: true, cadenceStartedAt: true } });
	if (!lead) throw notFound("Lead");
	if (lead.archivedAt) throw new HttpError(400, "Este lead já está arquivado");
	await prisma.$transaction(async (tx) => {
		await endCadence(tx, id, req.user.id, null);
		await tx.lead.update({ where: { id }, data: { archivedAt: new Date(), archivedById: req.user.id } });
		await tx.activity.create({ data: { leadId: id, type: "SYSTEM", title: "Lead arquivado", authorId: req.user.id } });
	});
	return ok(res, { id });
});

leadsRouter.post("/:id/restore", async (req, res) => {
	if (!isManager(req.user)) throw new HttpError(403, "Você não tem permissão para realizar esta ação.");
	const id = leadIdParam(req.params.id);
	const lead = await prisma.lead.findUnique({ where: { id }, select: { archivedAt: true } });
	if (!lead) throw notFound("Lead");
	if (!lead.archivedAt) throw new HttpError(400, "Este lead não está arquivado");
	await prisma.$transaction([
		prisma.lead.update({ where: { id }, data: { archivedAt: null, archivedById: null } }),
		prisma.activity.create({ data: { leadId: id, type: "SYSTEM", title: "Lead restaurado", authorId: req.user.id } }),
	]);
	return ok(res, await loadLead(id));
});

// Excluir de vez: só administradores e só leads já arquivados (ex.: cadastro duplicado ou pedido do titular)
leadsRouter.delete("/:id/permanent", requireRole("ADMIN"), async (req, res) => {
	const id = leadIdParam(String(req.params.id));
	const lead = await prisma.lead.findUnique({ where: { id }, select: { archivedAt: true } });
	if (!lead) throw notFound("Lead");
	if (!lead.archivedAt) throw new HttpError(400, "Arquive o lead antes de excluir de vez");
	await prisma.lead.delete({ where: { id } });
	return ok(res, { id });
});

leadsRouter.post("/:id/stage", async (req, res) => {
	const id = leadIdParam(req.params.id);
	const { stage, force } = parse(stageMoveSchema, req.body);
	// Travas da etapa: gestores podem mover mesmo assim
	await moveStage(id, stage, req.user.id, { enforceGates: !(force && isManager(req.user)) });
	return ok(res, await loadLead(id));
});

leadsRouter.post("/:id/win", async (req, res) => {
	const id = leadIdParam(req.params.id);
	await markAsWon(id, parse(winSchema, req.body), req.user.id);
	return ok(res, await loadLead(id));
});

// Corrige a data de fechamento de uma venda já registrada (gestores)
leadsRouter.patch("/:id/won-date", async (req, res) => {
	if (!isManager(req.user)) throw new HttpError(403, "Só gestores alteram a data de fechamento.");
	const id = leadIdParam(req.params.id);
	const { wonAt } = parse(wonDateSchema, req.body);
	await setWonDate(id, wonAt, req.user.id);
	return ok(res, await loadLead(id));
});

leadsRouter.post("/:id/lose", async (req, res) => {
	const id = leadIdParam(req.params.id);
	await markAsLost(id, parse(loseSchema, req.body), req.user.id);
	return ok(res, await loadLead(id));
});

leadsRouter.post("/:id/nurture", async (req, res) => {
	const id = leadIdParam(req.params.id);
	await markAsNurturing(id, parse(nurtureSchema, req.body), req.user.id);
	return ok(res, await loadLead(id));
});

leadsRouter.post("/:id/reopen", async (req, res) => {
	const id = leadIdParam(req.params.id);
	await reopen(id, req.user.id);
	return ok(res, await loadLead(id));
});

// Acordo do parceiro: desconto para o indicado, remuneração e responsável padrão das indicações
leadsRouter.patch("/:id/agreement", async (req, res) => {
	const id = leadIdParam(req.params.id);
	const body = parse(agreementSchema, req.body);
	const lead = await prisma.lead.findUnique({ where: { id }, select: { kind: true } });
	if (!lead) throw notFound("Lead");
	if (lead.kind !== "PARTNER") throw new HttpError(400, "Só parceiros têm acordo");
	await assertActiveUser(body.referralDefaultOwnerId);
	const withDiscount = body.agreementType === "DISCOUNT" || body.agreementType === "DISCOUNT_AND_COMMISSION";
	const withCommission = body.agreementType === "COMMISSION" || body.agreementType === "DISCOUNT_AND_COMMISSION";
	await prisma.$transaction([
		prisma.lead.update({
			where: { id },
			data: {
				agreementType: body.agreementType,
				// O que não faz parte do acordo é limpo
				discountType: withDiscount ? body.discountType : null,
				discountValue: withDiscount ? body.discountValue : null,
				discountMonths: withDiscount ? (body.discountMonths ?? null) : null,
				commissionType: withCommission ? body.commissionType : null,
				commissionValue: withCommission ? body.commissionValue : null,
				commissionMonths: withCommission ? (body.commissionMonths ?? null) : null,
				agreementNotes: body.agreementNotes,
				referralDefaultOwnerId: body.referralDefaultOwnerId ?? null,
			},
		}),
		prisma.activity.create({
			data: { leadId: id, type: "SYSTEM", title: "Acordo do parceiro atualizado", authorId: req.user.id },
		}),
	]);
	return ok(res, await loadLead(id));
});

const COMMISSION_STATUS_LABELS: Record<string, string> = {
	NOT_APPLICABLE: "não se aplica",
	PENDING: "pendente",
	PAID: "paga",
};

// Remuneração do parceiro na venda indicada: valor e status (não se aplica, pendente, paga)
leadsRouter.patch("/:id/commission", async (req, res) => {
	const id = leadIdParam(req.params.id);
	const body = parse(commissionSchema, req.body);
	const lead = await prisma.lead.findUnique({ where: { id }, select: { referredById: true } });
	if (!lead) throw notFound("Lead");
	if (!lead.referredById) throw new HttpError(400, "Este lead não foi indicado por parceiro");
	const paidAt = body.commissionStatus === "PAID" ? (body.commissionPaidAt ?? new Date()) : null;
	await prisma.$transaction([
		prisma.lead.update({
			where: { id },
			data: {
				commissionStatus: body.commissionStatus,
				commissionPaidAt: paidAt,
				...(body.commissionAmount !== undefined ? { commissionAmount: body.commissionAmount } : {}),
				...(body.referralDiscount !== undefined ? { referralDiscount: body.referralDiscount } : {}),
			},
		}),
		prisma.activity.create({
			data: {
				leadId: id,
				type: "SYSTEM",
				title: `Remuneração do parceiro: ${COMMISSION_STATUS_LABELS[body.commissionStatus]}`,
				authorId: req.user.id,
			},
		}),
	]);
	return ok(res, await loadLead(id));
});

// Parceiro (vende por nós e indica clientes) ou cliente em potencial (passa pelo funil)
leadsRouter.post("/:id/kind", async (req, res) => {
	const id = leadIdParam(req.params.id);
	const { kind } = parse(kindSchema, req.body);
	const lead = await prisma.lead.findUnique({
		where: { id },
		select: { kind: true, _count: { select: { referrals: true } } },
	});
	if (!lead) throw notFound("Lead");
	if (lead.kind === kind) return ok(res, await loadLead(id));
	if (kind === "PROSPECT" && lead._count.referrals > 0) {
		throw new HttpError(409, "Este parceiro tem indicações. Remova o vínculo das indicações antes de mudar.");
	}
	await prisma.$transaction([
		prisma.lead.update({
			where: { id },
			// Parceiro não é indicado por outro parceiro
			data: kind === "PARTNER" ? { kind, referredById: null } : { kind },
		}),
		prisma.activity.create({
			data: {
				leadId: id,
				type: "SYSTEM",
				title: kind === "PARTNER" ? "Marcado como parceiro" : "Voltou a ser cliente em potencial",
				authorId: req.user.id,
			},
		}),
	]);
	return ok(res, await loadLead(id));
});

// Cadência do playbook: a escolhida ou a sugerida pela situação; replace troca a cadência em andamento
leadsRouter.post("/:id/cadence", async (req, res) => {
	const id = leadIdParam(req.params.id);
	const { key, replace } = parse(cadenceStartSchema, req.body ?? {});
	const started = await prisma.$transaction(async (tx) => {
		if (replace) await endCadence(tx, id, req.user.id, "Cadência trocada");
		return startCadence(tx, id, req.user.id, new Date(), key);
	});
	const lead = await loadLead(id);
	notifySafely([started.assigneeId], {
		type: "TASK_ASSIGNED",
		title: `Cadência iniciada: ${lead.companyName ?? lead.name}`,
		body: `${req.user.name} iniciou a cadência "${started.name}" e as tarefas ficaram com você.`,
		leadId: id,
		actorId: req.user.id,
	});
	return ok(res, lead, undefined, 201);
});

// O lead respondeu: encerra a cadência e apaga as tarefas restantes
leadsRouter.post("/:id/cadence/reply", async (req, res) => {
	const id = leadIdParam(req.params.id);
	const { note, nextTask } = parse(cadenceReplySchema, req.body ?? {});
	await prisma.$transaction(async (tx) => {
		const lead = await tx.lead.findUnique({ where: { id }, select: { ownerId: true } });
		if (!lead) throw notFound("Lead");
		const ended = await endCadence(tx, id, req.user.id, "Lead respondeu: cadência encerrada");
		if (!ended) throw new HttpError(400, "Este lead não está em cadência");
		// O lead não pode ficar sem próximo passo: precisa de uma tarefa ou reunião em aberto
		if (!nextTask) {
			const pending = await tx.activity.count({
				where: { leadId: id, type: { in: ["TASK", "MEETING"] }, completedAt: null },
			});
			if (pending === 0) {
				throw new HttpError(400, "Defina o próximo passo: crie uma tarefa ou agende a reunião.", {
					code: "NEXT_STEP_REQUIRED",
				});
			}
		}
		if (note) await tx.activity.create({ data: { leadId: id, type: "NOTE", body: note, authorId: req.user.id } });
		if (nextTask) {
			await tx.activity.create({
				data: {
					leadId: id,
					type: "TASK",
					title: nextTask.title,
					dueAt: nextTask.dueAt,
					authorId: req.user.id,
					assigneeId: lead.ownerId ?? req.user.id,
				},
			});
		}
	});
	return ok(res, await loadLead(id));
});

leadsRouter.delete("/:id/cadence", async (req, res) => {
	const id = leadIdParam(req.params.id);
	const ended = await prisma.$transaction((tx) => endCadence(tx, id, req.user.id, "Cadência cancelada"));
	if (!ended) throw new HttpError(400, "Este lead não está em cadência");
	return ok(res, await loadLead(id));
});

leadsRouter.post("/:id/claim", async (req, res) => {
	const id = leadIdParam(req.params.id);
	const lead = await prisma.lead.findUnique({ where: { id }, select: { ownerId: true } });
	if (!lead) throw notFound("Lead");
	if (lead.ownerId) throw new HttpError(409, "Este lead já tem um responsável");
	await prisma.$transaction([
		prisma.lead.update({ where: { id }, data: { ownerId: req.user.id } }),
		prisma.activity.create({
			data: { leadId: id, type: "SYSTEM", title: `${req.user.name} assumiu o lead`, authorId: req.user.id },
		}),
	]);
	return ok(res, await loadLead(id));
});

leadsRouter.post("/:id/transfer", async (req, res) => {
	const id = leadIdParam(req.params.id);
	const { ownerId } = parse(transferSchema, req.body);
	const newOwner = await prisma.user.findUnique({ where: { id: ownerId }, select: { name: true, active: true } });
	if (!newOwner?.active) throw new HttpError(400, "Responsável inválido");
	const before = await prisma.lead.findUnique({
		where: { id },
		select: { ownerId: true, owner: { select: { name: true } } },
	});
	if (!before) throw notFound("Lead");
	await prisma.$transaction([
		prisma.lead.update({ where: { id }, data: { ownerId } }),
		// Quem assume deixa de constar como participante, para não aparecer duas vezes
		prisma.leadParticipant.deleteMany({ where: { leadId: id, userId: ownerId } }),
		// Tarefas pendentes da cadência acompanham o novo responsável
		prisma.activity.updateMany({
			where: { leadId: id, cadenceDay: { not: null }, completedAt: null },
			data: { assigneeId: ownerId },
		}),
		prisma.activity.create({
			data: { leadId: id, type: "SYSTEM", title: `Responsável alterado para ${newOwner.name}`, authorId: req.user.id },
		}),
	]);
	// Passagem de bastão: resumo padronizado para quem assume
	if (before.ownerId !== ownerId) {
		await createHandoffNotes(prisma, [{ id, fromName: before.owner?.name ?? null }], newOwner.name, req.user.id);
	}
	const transferred = await loadLead(id);
	notifySafely([ownerId], {
		type: "LEAD_ASSIGNED",
		title: `Lead transferido para você: ${transferred.companyName ?? transferred.name}`,
		body: `${req.user.name} passou este lead para você.`,
		leadId: id,
		actorId: req.user.id,
	});
	return ok(res, transferred);
});

leadsRouter.post("/:id/participants", async (req, res) => {
	const id = leadIdParam(req.params.id);
	const { userId, role } = parse(participantSchema, req.body);
	const [lead, user] = await Promise.all([
		prisma.lead.findUnique({ where: { id }, select: { ownerId: true } }),
		prisma.user.findUnique({ where: { id: userId }, select: userSummarySelect }),
	]);
	if (!lead) throw notFound("Lead");
	if (!user) throw notFound("Usuário");
	if (lead.ownerId === userId) throw new HttpError(400, "Essa pessoa já é a responsável pelo lead");
	await prisma.$transaction([
		prisma.leadParticipant.upsert({
			where: { leadId_userId: { leadId: id, userId } },
			create: { leadId: id, userId, role },
			update: { role },
		}),
		prisma.activity.create({
			data: {
				leadId: id,
				type: "SYSTEM",
				title: `${user.name} adicionado(a) ao processo como ${PARTICIPANT_ROLE_LABELS[role]}`,
				authorId: req.user.id,
			},
		}),
	]);
	const updated = await loadLead(id);
	notifySafely([userId], {
		type: "PARTICIPANT_ADDED",
		title: `Você entrou no processo de ${updated.companyName ?? updated.name}`,
		body: `${req.user.name} adicionou você como ${PARTICIPANT_ROLE_LABELS[role]}.`,
		leadId: id,
		actorId: req.user.id,
	});
	return ok(res, updated, undefined, 201);
});

leadsRouter.delete("/:id/participants/:userId", async (req, res) => {
	const id = leadIdParam(req.params.id);
	const participant = await prisma.leadParticipant.findUnique({
		where: { leadId_userId: { leadId: id, userId: req.params.userId } },
		include: { user: { select: { name: true } } },
	});
	if (!participant) throw notFound("Participante");
	await prisma.$transaction([
		prisma.leadParticipant.delete({ where: { id: participant.id } }),
		prisma.activity.create({
			data: {
				leadId: id,
				type: "SYSTEM",
				title: `${participant.user.name} removido(a) do processo`,
				authorId: req.user.id,
			},
		}),
	]);
	return ok(res, await loadLead(id));
});

leadsRouter.get("/:id/history", async (req, res) => {
	const id = leadIdParam(req.params.id);
	const events = await prisma.stageEvent.findMany({
		where: { leadId: id },
		orderBy: { createdAt: "asc" },
		include: { user: { select: userSummarySelect } },
	});
	return ok(res, events);
});
