import type { AuthUser } from "../../lib/auth.js";
import type { DealStage, DealStatus, DeclineReason, Prisma } from "../../lib/db.js";
import { HttpError, notFound } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { closingMoment } from "../../lib/time.js";
import { onDealEvent } from "../cadences/cadence.service.js";
import { type Pricing, computeAmount, parsePricing } from "../catalog/pricing.js";
import type { HandoffPromise } from "../handoffs/handoffs.schema.js";
import { savePromise } from "../handoffs/handoffs.service.js";
import { notifySafely } from "../notifications/notifications.service.js";
import { syncDealToRdSafely } from "../rdstation/rdstation.api.js";
import { STAGE_LABELS, STAGE_ORDER, missingFor } from "./stage-rules.js";

const DAY = 24 * 60 * 60 * 1000;

export const STATUS_LABELS: Record<DealStatus, string> = {
	OPEN: "Em andamento",
	STAND_BY: "Stand by",
	WON: "Ganho",
	DECLINED: "Declinado",
};

export const DECLINE_LABELS: Record<DeclineReason, string> = {
	PRICE: "Preço",
	NO_BUDGET: "Sem orçamento",
	COMPETITOR: "Fechou com concorrente",
	NO_RESPONSE: "Sem retorno do cliente",
	TIMING: "Momento errado",
	NOT_FIT: "Sem fit com o serviço",
	INTERNAL_SOLUTION: "Resolveu internamente",
	OTHER: "Outro",
};

/** Primeiro dia do mês (UTC) de uma data. */
export const monthStart = (date: Date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));

function safePricing(model: Parameters<typeof parsePricing>[0], raw: unknown): Pricing {
	try {
		return parsePricing(model, raw);
	} catch (error) {
		throw new HttpError(400, error instanceof Error ? error.message : "Valores inválidos");
	}
}

async function loadSnapshot(dealId: number) {
	const deal = await prisma.deal.findUnique({
		where: { id: dealId },
		include: {
			company: { select: { cnpj: true, name: true } },
			contact: { select: { name: true, phone: true, birthday: true } },
			service: { select: { name: true } },
			_count: { select: { proposals: true } },
		},
	});
	if (!deal) throw notFound("Negócio");
	return { deal, snapshot: { ...deal, proposalCount: deal._count.proposals } };
}

export const dealTitle = (deal: { company: { name: string }; service: { name: string } }) =>
	`${deal.company.name} · ${deal.service.name}`;

/** Ao entrar no pré-atendimento, cria a tarefa de primeiro contato para o responsável. */
async function onEnterStage(dealId: number, stage: DealStage, ownerId: string | null, actorId: string) {
	if (stage !== "PRE_SERVICE") return;
	await prisma.activity.create({
		data: {
			dealId,
			type: "CALL",
			title: "Primeiro contato",
			body: "Confirmar nome, telefone e aniversário do contato principal para avançar.",
			dueAt: new Date(Date.now() + DAY),
			assigneeId: ownerId ?? actorId,
			authorId: actorId,
		},
	});
}

export type CreateDealInput = {
	companyId: number;
	serviceId: number;
	contactId?: number | null;
	ownerId?: string | null;
	stage?: DealStage;
	temperature?: "COLD" | "WARM" | "HOT" | null;
	customerType?: "NEW" | "RETURNING";
	source?: string | null;
	expectedMonth?: Date | null;
	assumptions?: string | null;
	pricing?: Record<string, unknown>;
};

export async function createDeal(input: CreateDealInput, user: AuthUser) {
	const service = await prisma.service.findUnique({ where: { id: input.serviceId } });
	if (!service) throw notFound("Serviço");
	const company = await prisma.company.findUnique({ where: { id: input.companyId }, select: { id: true } });
	if (!company) throw notFound("Empresa");
	if (input.contactId) {
		const contact = await prisma.contact.findUnique({ where: { id: input.contactId } });
		if (contact?.companyId !== input.companyId) throw new HttpError(400, "O contato não é desta empresa");
	}
	const pricing = safePricing(service.pricingModel, input.pricing ?? service.defaultPricing);
	const stage = input.stage ?? "NEW_LEAD";
	const ownerId = input.ownerId === undefined ? user.id : input.ownerId;
	const deal = await prisma.deal.create({
		data: {
			companyId: input.companyId,
			serviceId: input.serviceId,
			contactId: input.contactId ?? null,
			ownerId,
			stage,
			temperature: input.temperature ?? null,
			customerType: input.customerType ?? "NEW",
			source: input.source ?? null,
			expectedMonth: input.expectedMonth ? monthStart(input.expectedMonth) : null,
			assumptions: input.assumptions ?? null,
			pricing,
			amount: computeAmount(service.pricingModel, pricing),
			stageEvents: { create: { toStage: stage, toStatus: "OPEN", userId: user.id } },
			activities: { create: { type: "SYSTEM", title: "Negócio criado", authorId: user.id, completedAt: new Date() } },
		},
		include: { company: { select: { name: true } }, service: { select: { name: true } } },
	});
	await onEnterStage(deal.id, stage, ownerId, user.id);
	notifySafely([ownerId], {
		type: "DEAL_ASSIGNED",
		title: `Novo negócio para você: ${dealTitle(deal)}`,
		dealId: deal.id,
		actorId: user.id,
	});
	return deal;
}

export type UpdateDealInput = Partial<Omit<CreateDealInput, "companyId" | "stage">> & {
	baseReceivedAt?: Date | null;
	kickoffAt?: Date | null;
	eventId?: number | null;
	partnerId?: number | null;
	commissionPercent?: number | null;
};

export async function updateDeal(dealId: number, input: UpdateDealInput, user: AuthUser) {
	const current = await prisma.deal.findUnique({
		where: { id: dealId },
		include: { service: true, owner: { select: { name: true } } },
	});
	if (!current) throw notFound("Negócio");
	const data: Prisma.DealUncheckedUpdateInput = {};
	const { pricing: rawPricing, serviceId, expectedMonth, ...rest } = input;
	Object.assign(data, rest);

	if (input.contactId) {
		const contact = await prisma.contact.findUnique({ where: { id: input.contactId } });
		if (contact?.companyId !== current.companyId) throw new HttpError(400, "O contato não é desta empresa");
	}

	let service = current.service;
	if (serviceId && serviceId !== current.serviceId) {
		const next = await prisma.service.findUnique({ where: { id: serviceId } });
		if (!next) throw notFound("Serviço");
		service = next;
		data.serviceId = serviceId;
	}
	if (rawPricing !== undefined || service.id !== current.serviceId) {
		const pricing = safePricing(
			service.pricingModel,
			rawPricing ?? (service.id === current.serviceId ? current.pricing : service.defaultPricing),
		);
		data.pricing = pricing;
		data.amount = computeAmount(service.pricingModel, pricing);
	}

	if (expectedMonth !== undefined) {
		const next = expectedMonth ? monthStart(expectedMonth) : null;
		data.expectedMonth = next;
		// Conta os adiamentos: mês previsto empurrado para depois
		if (current.expectedMonth && next && next.getTime() > current.expectedMonth.getTime())
			data.expectedMonthChanges = { increment: 1 };
		if ((current.expectedMonth?.getTime() ?? null) !== (next?.getTime() ?? null))
			data.forecastChanges = { create: { fromMonth: current.expectedMonth, toMonth: next, userId: user.id } };
	}

	const deal = await prisma.deal.update({
		where: { id: dealId },
		data,
		include: { company: { select: { name: true } }, service: { select: { name: true } } },
	});
	if (input.partnerId !== undefined || input.commissionPercent !== undefined || data.amount !== undefined)
		await syncCommission(dealId, user);
	if (input.ownerId && input.ownerId !== current.ownerId)
		await registerHandoff(dealId, input.ownerId, user, current.owner?.name);
	return deal;
}

const fmtDate = (d: Date | null | undefined) =>
	d ? d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—";
const fmtMoney = (v: unknown) =>
	Number(v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

/** Monta o resumo de passagem de bastão: situação, contato, tarefas abertas e últimas anotações. */
export async function buildHandoffNote(dealId: number) {
	const deal = await prisma.deal.findUnique({
		where: { id: dealId },
		include: {
			company: { select: { name: true } },
			service: { select: { name: true } },
			contact: { select: { name: true, phone: true, email: true } },
			owner: { select: { name: true } },
			activities: {
				where: {
					OR: [
						{ completedAt: null, dueAt: { not: null } },
						{ type: { in: ["NOTE", "CALL", "MEETING", "EMAIL", "WHATSAPP"] } },
					],
				},
				orderBy: { createdAt: "desc" },
				take: 20,
				select: { type: true, title: true, body: true, dueAt: true, completedAt: true, createdAt: true },
			},
		},
	});
	if (!deal) throw notFound("Negócio");
	const open = deal.activities.filter((a) => !a.completedAt && a.dueAt);
	const notes = deal.activities.filter((a) => a.completedAt || !a.dueAt).slice(0, 3);
	const lines = [
		`Etapa: ${STAGE_LABELS[deal.stage]} · Situação: ${STATUS_LABELS[deal.status]}`,
		`Valor estimado: ${fmtMoney(deal.amount)} · Mês previsto: ${deal.expectedMonth ? deal.expectedMonth.toISOString().slice(0, 7) : "—"}`,
		`Contato: ${deal.contact ? [deal.contact.name, deal.contact.phone, deal.contact.email].filter(Boolean).join(" · ") : "sem contato principal"}`,
		`Último contato: ${fmtDate(deal.lastContactAt)} · Reunião: ${fmtDate(deal.meetingAt)} · Proposta enviada: ${fmtDate(deal.proposalSentAt)}`,
	];
	if (deal.assumptions) lines.push(`Premissas: ${deal.assumptions.slice(0, 400)}`);
	lines.push(
		open.length
			? `Tarefas abertas: ${open.map((a) => `${a.title ?? a.type} (${fmtDate(a.dueAt)})`).join("; ")}`
			: "Tarefas abertas: nenhuma",
	);
	if (notes.length)
		lines.push(
			`Últimos registros: ${notes.map((a) => `${fmtDate(a.createdAt)} ${a.title ?? ""} ${a.body ? `- ${a.body.slice(0, 160)}` : ""}`.trim()).join(" | ")}`,
		);
	return { deal, text: lines.join("\n") };
}

/** Troca de responsável: registra a nota de passagem de bastão, passa as tarefas abertas e avisa o novo dono. */
export async function registerHandoff(dealId: number, toOwnerId: string, user: AuthUser, fromName?: string | null) {
	const { deal, text } = await buildHandoffNote(dealId);
	const to = await prisma.user.findUnique({ where: { id: toOwnerId }, select: { name: true } });
	await prisma.activity.create({
		data: {
			dealId,
			type: "NOTE",
			title: `Passagem de bastão: ${fromName ?? "sem responsável"} → ${to?.name ?? "novo responsável"}`,
			body: text,
			authorId: user.id,
			completedAt: new Date(),
		},
	});
	await prisma.activity.updateMany({
		where: { dealId, completedAt: null, dueAt: { not: null } },
		data: { assigneeId: toOwnerId },
	});
	notifySafely([toOwnerId], {
		type: "DEAL_ASSIGNED",
		title: `Negócio passado para você: ${dealTitle(deal)}`,
		body: text,
		dealId,
		actorId: user.id,
	});
}

export async function archiveDeal(dealId: number, user: AuthUser) {
	const deal = await prisma.deal.findUnique({ where: { id: dealId }, select: { id: true, archivedAt: true } });
	if (!deal) throw notFound("Negócio");
	if (deal.archivedAt) return deal;
	return prisma.deal.update({
		where: { id: dealId },
		data: {
			archivedAt: new Date(),
			activities: {
				create: { type: "SYSTEM", title: "Negócio arquivado", authorId: user.id, completedAt: new Date() },
			},
		},
	});
}

export async function restoreDeal(dealId: number, user: AuthUser) {
	const deal = await prisma.deal.findUnique({ where: { id: dealId }, select: { id: true } });
	if (!deal) throw notFound("Negócio");
	return prisma.deal.update({
		where: { id: dealId },
		data: {
			archivedAt: null,
			activities: {
				create: { type: "SYSTEM", title: "Negócio restaurado", authorId: user.id, completedAt: new Date() },
			},
		},
	});
}

export type BulkInput = {
	ids: number[];
	action: "owner" | "standBy" | "expectedMonth" | "archive" | "reopen";
	ownerId?: string;
	expectedMonth?: Date | null;
	until?: Date | null;
	note?: string | null;
};

/** Aplica a mesma ação em vários negócios. Erros individuais não param o lote. */
export async function bulkUpdateDeals(input: BulkInput, user: AuthUser) {
	if (input.action === "owner" && !input.ownerId) throw new HttpError(400, "Escolha o novo responsável");
	if (input.action === "expectedMonth" && input.expectedMonth === undefined)
		throw new HttpError(400, "Escolha o mês previsto");
	let done = 0;
	const errors: { id: number; message: string }[] = [];
	const owners = new Map(
		(
			await prisma.deal.findMany({
				where: { id: { in: input.ids } },
				select: { id: true, owner: { select: { name: true } } },
			})
		).map((d) => [d.id, d.owner?.name ?? null]),
	);
	for (const id of input.ids) {
		try {
			if (input.action === "owner" && input.ownerId) {
				await prisma.deal.update({ where: { id }, data: { ownerId: input.ownerId } });
				await registerHandoff(id, input.ownerId, user, owners.get(id));
			} else if (input.action === "standBy") {
				await changeStatus(id, { status: "STAND_BY", until: input.until ?? null, note: input.note ?? null }, user);
			} else if (input.action === "reopen") {
				await changeStatus(id, { status: "OPEN", note: input.note ?? null }, user);
			} else if (input.action === "expectedMonth") {
				await updateDeal(id, { expectedMonth: input.expectedMonth ?? null }, user);
			} else if (input.action === "archive") {
				await archiveDeal(id, user);
			}
			done++;
		} catch (error) {
			errors.push({ id, message: error instanceof Error ? error.message : "Erro" });
		}
	}
	return { done, errors };
}

export async function moveStage(dealId: number, toStage: DealStage, user: AuthUser) {
	const { deal, snapshot } = await loadSnapshot(dealId);
	if (deal.status !== "OPEN") throw new HttpError(409, "Reabra o negócio antes de mudar a etapa");
	if (deal.stage === toStage) return deal;
	const forward = STAGE_ORDER.indexOf(toStage) > STAGE_ORDER.indexOf(deal.stage);
	if (forward) {
		const missing = missingFor(toStage, snapshot);
		if (missing.length)
			throw new HttpError(422, `Para ir para ${STAGE_LABELS[toStage]}, preencha: ${missing.join(", ")}`, { missing });
	}
	const now = new Date();
	const updated = await prisma.deal.update({
		where: { id: dealId },
		data: {
			stage: toStage,
			stageChangedAt: now,
			lastStatusAt: now,
			stageEvents: {
				create: { fromStage: deal.stage, toStage, fromStatus: deal.status, toStatus: deal.status, userId: user.id },
			},
			activities: {
				create: {
					type: "STAGE_CHANGE",
					title: `${STAGE_LABELS[deal.stage]} → ${STAGE_LABELS[toStage]}`,
					authorId: user.id,
					completedAt: now,
				},
			},
		},
	});
	if (forward) await onEnterStage(dealId, toStage, deal.ownerId, user.id);
	await onDealEvent(dealId, { stage: toStage }, user.id);
	syncDealToRdSafely(dealId);
	return updated;
}

export type StatusInput = {
	status: DealStatus;
	reason?: DeclineReason;
	note?: string | null;
	until?: Date | null;
	/** Dia do fechamento (AAAA-MM-DD). Padrão: hoje. Não aceita data futura. */
	closedOn?: string | null;
	/** Handoff para a operação (escopo, prazo, success fee, condições e responsável), gravado no ganho. */
	handoff?: HandoffPromise;
};

export async function changeStatus(dealId: number, input: StatusInput, user: AuthUser) {
	const { deal, snapshot } = await loadSnapshot(dealId);
	if (deal.status === input.status) return deal;
	const now = new Date();
	const data: Prisma.DealUncheckedUpdateInput = { status: input.status, lastStatusAt: now };
	let title = "";
	if (input.status === "WON") {
		const missing = missingFor("WON", snapshot);
		if (missing.length)
			throw new HttpError(422, `Para marcar como ganho, preencha: ${missing.join(", ")}`, { missing });
		const closed = input.closedOn ? closingMoment(input.closedOn) : now;
		if (!closed) throw new HttpError(400, "A data de fechamento não pode ser futura");
		Object.assign(data, { wonAt: closed, closedAt: closed, declineReason: null, declineNote: null });
		title = "Negócio ganho";
		// Primeiro ganho: a empresa entra na carteira de clientes
		await prisma.company.updateMany({
			where: { id: deal.companyId, customerSince: null },
			data: { customerSince: now, health: "HEALTHY", healthUpdatedAt: now },
		});
	} else if (input.status === "DECLINED") {
		if (!input.reason) throw new HttpError(400, "Escolha o motivo");
		if (input.reason === "OTHER" && !input.note?.trim()) throw new HttpError(400, "Descreva o motivo");
		const closed = input.closedOn ? closingMoment(input.closedOn) : now;
		if (!closed) throw new HttpError(400, "A data de fechamento não pode ser futura");
		Object.assign(data, { closedAt: closed, declineReason: input.reason, declineNote: input.note ?? null });
		title = `Declinado: ${DECLINE_LABELS[input.reason]}`;
	} else if (input.status === "STAND_BY") {
		Object.assign(data, { standByUntil: input.until ?? null });
		title = "Em stand by";
	} else {
		Object.assign(data, { closedAt: null, wonAt: null, declineReason: null, declineNote: null, standByUntil: null });
		title = "Negócio reaberto";
	}
	const updated = await prisma.deal.update({
		where: { id: dealId },
		data: {
			...data,
			stageEvents: {
				create: {
					fromStage: deal.stage,
					toStage: deal.stage,
					fromStatus: deal.status,
					toStatus: input.status,
					userId: user.id,
				},
			},
			activities: {
				create: { type: "STAGE_CHANGE", title, body: input.note ?? null, authorId: user.id, completedAt: now },
			},
		},
	});
	if (input.status === "WON") await afterWin(dealId, input.handoff, deal.ownerId, user);
	await syncCommission(dealId, user);
	await onDealEvent(dealId, { status: input.status }, user.id);
	// Toda mudança de situação (inclusive em lote) vai para o RD Station
	syncDealToRdSafely(dealId);
	return updated;
}

/** Gestores corrigem a data de fechamento de um negócio já ganho ou declinado. */
export async function setClosingDate(dealId: number, closedOn: string, user: AuthUser) {
	const deal = await prisma.deal.findUnique({ where: { id: dealId }, select: { status: true } });
	if (!deal) throw notFound("Negócio");
	if (deal.status !== "WON" && deal.status !== "DECLINED") throw new HttpError(409, "O negócio ainda não foi fechado");
	const closed = closingMoment(closedOn);
	if (!closed) throw new HttpError(400, "A data de fechamento não pode ser futura");
	const updated = await prisma.deal.update({
		where: { id: dealId },
		data: {
			closedAt: closed,
			...(deal.status === "WON" ? { wonAt: closed } : {}),
			activities: {
				create: {
					type: "SYSTEM",
					title: `Data de fechamento alterada para ${closedOn.split("-").reverse().join("/")}`,
					authorId: user.id,
					completedAt: new Date(),
				},
			},
		},
	});
	if (deal.status === "WON") await syncCommission(dealId, user);
	return updated;
}

/**
 * Comissão do parceiro: nasce "a pagar" quando o negócio com parceiro é ganho,
 * acompanha valor e percentual enquanto não for liberada e é cancelada se o negócio for reaberto.
 */
export async function syncCommission(dealId: number, user: AuthUser | null) {
	const deal = await prisma.deal.findUnique({
		where: { id: dealId },
		select: {
			status: true,
			amount: true,
			partnerId: true,
			commissionPercent: true,
			partner: { select: { name: true, commissionPercent: true } },
			company: { select: { name: true } },
			commission: true,
		},
	});
	if (!deal) return;
	const current = deal.commission;
	if (deal.status !== "WON" || !deal.partnerId || !deal.partner) {
		if (current && current.status === "PENDING")
			await prisma.commission.update({ where: { id: current.id }, data: { status: "CANCELED" } });
		return;
	}
	// Liberada ou paga: não mexe mais
	if (current && (current.status === "APPROVED" || current.status === "PAID")) return;
	const percent = Number(deal.commissionPercent ?? deal.partner.commissionPercent ?? 0);
	if (percent <= 0) return;
	const base = Number(deal.amount);
	const data = {
		partnerId: deal.partnerId,
		baseAmount: base,
		percent,
		amount: Math.round(base * percent) / 100,
		status: "PENDING" as const,
	};
	if (current) {
		await prisma.commission.update({ where: { id: current.id }, data });
		return;
	}
	await prisma.commission.create({ data: { ...data, dealId } });
	const managers = await prisma.user.findMany({
		where: { active: true, role: { in: ["ADMIN", "DIRECTOR", "MANAGER"] } },
		select: { id: true },
	});
	notifySafely(
		managers.map((m) => m.id),
		{
			type: "COMMISSION_CREATED",
			title: `Comissão a pagar: ${deal.partner.name} (${deal.company.name})`,
			body: `${percent}% sobre o valor ganho`,
			dealId,
			link: "/parceiros",
			actorId: user?.id,
		},
	);
}

/** Ganho: grava o handoff ou, sem ele (ex.: contrato assinado), avisa o responsável para registrar. */
async function afterWin(dealId: number, handoff: HandoffPromise | undefined, ownerId: string | null, user: AuthUser) {
	if (handoff) {
		await savePromise(dealId, handoff, user.id);
		return;
	}
	const exists = await prisma.handoff.findUnique({ where: { dealId }, select: { id: true } });
	if (exists || !ownerId) return;
	notifySafely([ownerId], {
		type: "HANDOFF_MISSING",
		title: "Registre o handoff do negócio ganho",
		body: "Escopo vendido, prazo prometido, success fee estimado, condições especiais e responsável pela entrega.",
		dealId,
		actorId: user.id,
	});
}

/** O que falta para a próxima etapa (e para ganhar), mostrado no card do negócio. */
export async function requirementsFor(dealId: number) {
	const { deal, snapshot } = await loadSnapshot(dealId);
	const nextIndex = STAGE_ORDER.indexOf(deal.stage) + 1;
	const next = STAGE_ORDER[nextIndex] ?? null;
	return {
		nextStage: next,
		missingForNext: next ? missingFor(next, snapshot) : [],
		missingForWon: missingFor("WON", snapshot),
	};
}
