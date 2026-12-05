import type { AuthUser } from "../../lib/auth.js";
import type { DealStage, DealStatus, DeclineReason, Prisma } from "../../lib/db.js";
import { HttpError, notFound } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { type Pricing, computeAmount, parsePricing } from "../catalog/pricing.js";
import { notifySafely } from "../notifications/notifications.service.js";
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
};

export async function updateDeal(dealId: number, input: UpdateDealInput, user: AuthUser) {
	const current = await prisma.deal.findUnique({ where: { id: dealId }, include: { service: true } });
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
	}

	const deal = await prisma.deal.update({
		where: { id: dealId },
		data,
		include: { company: { select: { name: true } }, service: { select: { name: true } } },
	});
	if (input.ownerId && input.ownerId !== current.ownerId) {
		await prisma.activity.create({
			data: {
				dealId,
				type: "SYSTEM",
				title: "Responsável alterado",
				authorId: user.id,
				completedAt: new Date(),
			},
		});
		notifySafely([input.ownerId], {
			type: "DEAL_ASSIGNED",
			title: `Negócio passado para você: ${dealTitle(deal)}`,
			dealId,
			actorId: user.id,
		});
	}
	return deal;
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
	return updated;
}

export type StatusInput = {
	status: DealStatus;
	reason?: DeclineReason;
	note?: string | null;
	until?: Date | null;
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
		Object.assign(data, { wonAt: now, closedAt: now, declineReason: null, declineNote: null });
		title = "Negócio ganho";
	} else if (input.status === "DECLINED") {
		if (!input.reason) throw new HttpError(400, "Escolha o motivo");
		if (input.reason === "OTHER" && !input.note?.trim()) throw new HttpError(400, "Descreva o motivo");
		Object.assign(data, { closedAt: now, declineReason: input.reason, declineNote: input.note ?? null });
		title = `Declinado: ${DECLINE_LABELS[input.reason]}`;
	} else if (input.status === "STAND_BY") {
		Object.assign(data, { standByUntil: input.until ?? null });
		title = "Em stand by";
	} else {
		Object.assign(data, { closedAt: null, wonAt: null, declineReason: null, declineNote: null, standByUntil: null });
		title = "Negócio reaberto";
	}
	return prisma.deal.update({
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
