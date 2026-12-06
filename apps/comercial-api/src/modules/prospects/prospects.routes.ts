import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "../../lib/db.js";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { isManager } from "../../middlewares/auth.js";
import { createDeal } from "../deals/deals.service.js";
import { notifySafely } from "../notifications/notifications.service.js";

/** Prospecção do SDR (M5 / T29): lista de empresas-alvo, tentativas de contato e passagem ao executivo. */
export const prospectsRouter = Router();

const STATUS = ["NEW", "CONTACTING", "QUALIFIED", "HANDED_OFF", "DISCARDED"] as const;
const CHANNELS = ["CALL", "WHATSAPP", "EMAIL", "LINKEDIN", "VISIT", "EVENT", "OTHER"] as const;
const OUTCOMES = ["NO_ANSWER", "CALL_BACK", "INTERESTED", "NOT_INTERESTED", "WRONG_CONTACT", "MEETING_SET"] as const;
const userSelect = { id: true, name: true, color: true } as const;
const text = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.nullish()
		.transform((v) => v || null);

const prospectInclude = {
	company: {
		select: {
			id: true,
			name: true,
			segment: true,
			cnpj: true,
			contractsQty: true,
			website: true,
			aiResearch: true,
			aiResearchAt: true,
		},
	},
	contact: {
		select: {
			id: true,
			name: true,
			phone: true,
			phone2: true,
			phone3: true,
			email: true,
			jobTitle: true,
			dataOrigin: true,
			whatsappConsent: true,
			whatsappConsentAt: true,
			whatsappConsentText: true,
		},
	},
	owner: { select: userSelect },
	executive: { select: userSelect },
	service: { select: { id: true, name: true } },
	deal: { select: { id: true, stage: true, status: true } },
	_count: { select: { attempts: true } },
} satisfies Prisma.ProspectInclude;

prospectsRouter.get("/", async (req, res) => {
	const where: Prisma.ProspectWhereInput = {};
	const status = String(req.query.status ?? "");
	if (status) where.status = { in: status.split(",") as (typeof STATUS)[number][] };
	if (req.query.ownerId) where.ownerId = String(req.query.ownerId);
	if (req.query.mine === "true") where.OR = [{ ownerId: req.user.id }, { executiveId: req.user.id }];
	if (req.query.category) where.category = String(req.query.category);
	const search = String(req.query.search ?? "").trim();
	if (search) where.company = { name: { contains: search, mode: "insensitive" } };
	const [prospects, categories] = await Promise.all([
		prisma.prospect.findMany({
			where,
			include: prospectInclude,
			orderBy: [{ nextAttemptAt: { sort: "asc", nulls: "last" } }, { updatedAt: "desc" }],
			take: 500,
		}),
		prisma.prospect.findMany({
			where: { category: { not: null } },
			select: { category: true },
			distinct: ["category"],
		}),
	]);
	return ok(res, { prospects, categories: categories.map((c) => c.category).filter(Boolean) }, prospects.length);
});

prospectsRouter.get("/:id", async (req, res) => {
	const prospect = await prisma.prospect.findUnique({
		where: { id: Number(req.params.id) },
		include: {
			...prospectInclude,
			attempts: { include: { user: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" } },
		},
	});
	if (!prospect) throw notFound("Prospect");
	return ok(res, prospect);
});

const createSchema = z.object({
	companyId: z.coerce.number().int().positive().nullish(),
	companyName: text(160),
	segment: text(120),
	contractsQty: z.coerce.number().int().min(0).nullish(),
	contactId: z.coerce.number().int().positive().nullish(),
	contactName: text(120),
	contactPhone: text(40),
	contactEmail: z
		.string()
		.trim()
		.email("E-mail inválido")
		.nullish()
		.or(z.literal("").transform(() => null)),
	serviceId: z.coerce.number().int().positive().nullish(),
	ownerId: z.string().nullish(),
	executiveId: z.string().nullish(),
	category: text(120),
	source: text(120),
	notes: text(4000),
	nextAttemptAt: z.coerce.date().nullish(),
});

prospectsRouter.post("/", async (req, res) => {
	const body = parse(createSchema, req.body);
	let companyId = body.companyId ?? null;
	if (!companyId) {
		if (!body.companyName) throw new HttpError(400, "Informe a empresa");
		const existing = await prisma.company.findFirst({
			where: { name: { equals: body.companyName, mode: "insensitive" } },
			select: { id: true },
		});
		companyId =
			existing?.id ??
			(
				await prisma.company.create({
					data: { name: body.companyName, segment: body.segment, contractsQty: body.contractsQty ?? null },
				})
			).id;
	}
	let contactId = body.contactId ?? null;
	if (!contactId && body.contactName) {
		const count = await prisma.contact.count({ where: { companyId } });
		contactId = (
			await prisma.contact.create({
				data: {
					companyId,
					name: body.contactName,
					phone: body.contactPhone,
					email: body.contactEmail ?? null,
					isPrimary: count === 0,
				},
			})
		).id;
	}
	const prospect = await prisma.prospect.create({
		data: {
			companyId,
			contactId,
			serviceId: body.serviceId ?? null,
			ownerId: body.ownerId === undefined ? req.user.id : body.ownerId,
			executiveId: body.executiveId ?? null,
			category: body.category,
			source: body.source,
			notes: body.notes,
			nextAttemptAt: body.nextAttemptAt ?? null,
		},
		include: prospectInclude,
	});
	return ok(res, prospect, undefined, 201);
});

prospectsRouter.patch("/:id", async (req, res) => {
	const body = parse(
		z
			.object({
				contactId: z.coerce.number().int().positive().nullish(),
				serviceId: z.coerce.number().int().positive().nullish(),
				ownerId: z.string().nullish(),
				executiveId: z.string().nullish(),
				category: text(120),
				source: text(120),
				notes: text(4000),
				status: z.enum(STATUS).optional(),
				nextAttemptAt: z.coerce.date().nullish(),
				discardReason: text(500),
			})
			.partial(),
		req.body,
	);
	if (body.status === "HANDED_OFF") throw new HttpError(400, "Use a passagem ao executivo para criar o negócio");
	const data = Object.fromEntries(Object.entries(body).filter(([key]) => key in req.body));
	const prospect = await prisma.prospect.update({
		where: { id: Number(req.params.id) },
		data,
		include: prospectInclude,
	});
	return ok(res, prospect);
});

prospectsRouter.delete("/:id", async (req, res) => {
	const prospect = await prisma.prospect.findUnique({
		where: { id: Number(req.params.id) },
		select: { ownerId: true },
	});
	if (!prospect) throw notFound("Prospect");
	if (prospect.ownerId !== req.user.id && !isManager(req.user))
		throw new HttpError(403, "Só o SDR responsável ou um gestor");
	await prisma.prospect.delete({ where: { id: Number(req.params.id) } });
	return ok(res, { id: Number(req.params.id) });
});

/** Registra uma tentativa de contato com data, canal e resultado. */
prospectsRouter.post("/:id/attempts", async (req, res) => {
	const id = Number(req.params.id);
	const body = parse(
		z.object({
			channel: z.enum(CHANNELS),
			outcome: z.enum(OUTCOMES),
			note: text(2000),
			nextAttemptAt: z.coerce.date().nullish(),
		}),
		req.body,
	);
	const prospect = await prisma.prospect.findUnique({ where: { id }, select: { status: true } });
	if (!prospect) throw notFound("Prospect");
	const now = new Date();
	const nextStatus =
		prospect.status === "HANDED_OFF"
			? "HANDED_OFF"
			: body.outcome === "INTERESTED" || body.outcome === "MEETING_SET"
				? "QUALIFIED"
				: body.outcome === "NOT_INTERESTED"
					? "DISCARDED"
					: "CONTACTING";
	const [attempt] = await prisma.$transaction([
		prisma.prospectAttempt.create({
			data: { prospectId: id, channel: body.channel, outcome: body.outcome, note: body.note, userId: req.user.id },
		}),
		prisma.prospect.update({
			where: { id },
			data: {
				lastAttemptAt: now,
				nextAttemptAt: body.nextAttemptAt ?? null,
				status: nextStatus,
				...(nextStatus === "DISCARDED" ? { discardReason: body.note ?? "Sem interesse" } : {}),
			},
		}),
	]);
	return ok(res, attempt, undefined, 201);
});

/**
 * Passagem de bastão ao executivo: cria o negócio em Pré-atendimento com o serviço escolhido,
 * leva o histórico de tentativas como anotação e avisa o executivo.
 */
prospectsRouter.post("/:id/handoff", async (req, res) => {
	const id = Number(req.params.id);
	const body = parse(
		z.object({
			executiveId: z.string().min(1, "Escolha o executivo"),
			serviceId: z.coerce.number().int().positive("Escolha o serviço"),
			note: text(2000),
		}),
		req.body,
	);
	const prospect = await prisma.prospect.findUnique({
		where: { id },
		include: { company: { select: { name: true } }, attempts: { orderBy: { createdAt: "asc" } } },
	});
	if (!prospect) throw notFound("Prospect");
	if (prospect.dealId) throw new HttpError(409, "Este prospect já virou negócio");
	const deal = await createDeal(
		{
			companyId: prospect.companyId,
			serviceId: body.serviceId,
			contactId: prospect.contactId,
			ownerId: body.executiveId,
			stage: "PRE_SERVICE",
			source: prospect.source ?? (prospect.category ? `Prospecção: ${prospect.category}` : "Prospecção SDR"),
		},
		req.user,
	);
	const history = prospect.attempts
		.map(
			(a) => `${a.createdAt.toLocaleDateString("pt-BR")}: ${a.channel} · ${a.outcome}${a.note ? ` · ${a.note}` : ""}`,
		)
		.join("\n");
	await prisma.activity.create({
		data: {
			dealId: deal.id,
			type: "NOTE",
			title: "Passagem de bastão do SDR",
			body: [body.note, prospect.notes, history ? `Tentativas:\n${history}` : ""].filter(Boolean).join("\n\n"),
			authorId: req.user.id,
			completedAt: new Date(),
		},
	});
	await prisma.prospect.update({
		where: { id },
		data: {
			status: "HANDED_OFF",
			handedOffAt: new Date(),
			dealId: deal.id,
			executiveId: body.executiveId,
			serviceId: body.serviceId,
		},
	});
	notifySafely([body.executiveId], {
		type: "PROSPECT_HANDOFF",
		title: `Lead qualificado do SDR: ${prospect.company.name}`,
		body: body.note,
		dealId: deal.id,
		actorId: req.user.id,
	});
	return ok(res, { dealId: deal.id }, undefined, 201);
});

/** Base fria: cola uma lista de empresas (uma por linha: Empresa; Segmento; Contato; Telefone; E-mail). */
prospectsRouter.post("/bulk", async (req, res) => {
	const body = parse(
		z.object({
			lines: z.string().max(200_000),
			category: text(120),
			ownerId: z.string().nullish(),
		}),
		req.body,
	);
	let created = 0;
	let skipped = 0;
	for (const line of body.lines.split(/\r?\n/)) {
		const [name, segment, contactName, phone, email] = line.split(/[;\t]/).map((p) => p?.trim() ?? "");
		if (!name) continue;
		const company =
			(await prisma.company.findFirst({
				where: { name: { equals: name, mode: "insensitive" } },
				select: { id: true },
			})) ?? (await prisma.company.create({ data: { name, segment: segment || null }, select: { id: true } }));
		const already = await prisma.prospect.findFirst({
			where: { companyId: company.id, status: { in: ["NEW", "CONTACTING", "QUALIFIED"] } },
			select: { id: true },
		});
		if (already) {
			skipped++;
			continue;
		}
		const contact = contactName
			? await prisma.contact.create({
					data: {
						companyId: company.id,
						name: contactName,
						phone: phone || null,
						email: email?.includes("@") ? email : null,
					},
				})
			: null;
		await prisma.prospect.create({
			data: {
				companyId: company.id,
				contactId: contact?.id ?? null,
				ownerId: body.ownerId === undefined ? req.user.id : body.ownerId,
				category: body.category ?? "Base fria",
				source: "Base fria",
			},
		});
		created++;
	}
	return ok(res, { created, skipped });
});
