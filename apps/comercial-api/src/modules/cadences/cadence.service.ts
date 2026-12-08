import type { AuthUser } from "../../lib/auth.js";
import type { ActivityType, DealStage } from "../../lib/db.js";
import { HttpError, notFound } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { notifySafely } from "../notifications/notifications.service.js";
import { CADENCES, type CadenceDefinition, cadenceByKey, renderMessage } from "./cadence.defaults.js";
import { isPaused, pausePlan } from "./cadence.pause.js";

const DAY = 24 * 60 * 60 * 1000;
const STAGES: DealStage[] = ["NEW_LEAD", "PRE_SERVICE", "PRESENTATION", "PROPOSAL", "CONTRACT"];

function definition(key: string) {
	const def = cadenceByKey(key);
	if (!def) throw new HttpError(400, "Cadência desconhecida");
	return def;
}

const touchTitle = (def: CadenceDefinition, index: number) =>
	`${def.name} ${index + 1}/${def.steps.length}: ${def.steps[index].title}`;

async function createTouch(
	cadence: { id: string; dealId: number; key: string },
	index: number,
	from: Date,
	assigneeId: string | null,
	authorId: string,
) {
	const def = definition(cadence.key);
	const step = def.steps[index];
	return prisma.activity.create({
		data: {
			dealId: cadence.dealId,
			type: step.channel as ActivityType,
			title: touchTitle(def, index),
			dueAt: new Date(from.getTime() + step.afterDays * DAY),
			assigneeId: assigneeId ?? authorId,
			authorId,
			cadenceId: cadence.id,
			cadenceStep: index,
		},
	});
}

/** Apaga o toque em aberto (ainda não feito) de uma cadência. */
const dropOpenTouches = (cadenceId: string) => prisma.activity.deleteMany({ where: { cadenceId, completedAt: null } });

async function logSystem(dealId: number, title: string, userId: string | null, body?: string | null) {
	await prisma.activity.create({
		data: { dealId, type: "SYSTEM", title, body: body ?? null, authorId: userId, completedAt: new Date() },
	});
}

export async function activeCadence(dealId: number) {
	return prisma.dealCadence.findFirst({ where: { dealId, status: "ACTIVE" }, orderBy: { startedAt: "desc" } });
}

/** Inicia uma cadência. Se já houver outra ativa, ela é trocada (fica registrada como "trocada"). */
export async function startCadence(dealId: number, key: string, user: AuthUser, reason?: string | null) {
	const def = definition(key);
	const deal = await prisma.deal.findUnique({
		where: { id: dealId },
		select: { id: true, ownerId: true, status: true },
	});
	if (!deal) throw notFound("Negócio");
	if (deal.status === "WON" || deal.status === "DECLINED")
		throw new HttpError(409, "Reabra o negócio antes de iniciar uma cadência");
	const current = await activeCadence(dealId);
	if (current) {
		await dropOpenTouches(current.id);
		await prisma.dealCadence.update({
			where: { id: current.id },
			data: { status: "SWITCHED", endedAt: new Date(), endedReason: reason ?? `Trocada por ${def.name}` },
		});
		await logSystem(
			dealId,
			`Cadência trocada: ${cadenceByKey(current.key)?.name ?? current.key} → ${def.name}`,
			user.id,
			reason,
		);
	} else {
		await logSystem(dealId, `Cadência iniciada: ${def.name}`, user.id, reason);
	}
	// A cadência pós-proposta substitui o lembrete simples de FUP criado ao enviar a proposta
	if (key === "PROPOSAL")
		await prisma.activity.deleteMany({
			where: {
				dealId,
				cadenceId: null,
				completedAt: null,
				type: "FOLLOW_UP",
				title: { startsWith: "FUP da proposta" },
			},
		});
	const cadence = await prisma.dealCadence.create({
		data: { dealId, key, totalSteps: def.steps.length, startedById: user.id },
	});
	await createTouch(cadence, 0, new Date(), deal.ownerId, user.id);
	return cadence;
}

/** Chamado quando um toque é concluído: conta o toque e cria o próximo a partir de agora. */
export async function onTouchCompleted(activityId: string, user: AuthUser | null, skipped = false) {
	const touch = await prisma.activity.findUnique({
		where: { id: activityId },
		select: { id: true, cadenceId: true, cadenceStep: true, assigneeId: true, completedAt: true },
	});
	if (!touch?.cadenceId || touch.cadenceStep === null || !touch.completedAt) return;
	const cadence = await prisma.dealCadence.findUnique({
		where: { id: touch.cadenceId },
		include: { deal: { select: { id: true, ownerId: true, company: { select: { name: true } } } } },
	});
	if (!cadence || cadence.status !== "ACTIVE" || touch.cadenceStep !== cadence.doneSteps) return;
	const def = definition(cadence.key);
	const done = cadence.doneSteps + 1;
	if (done >= def.steps.length) {
		await prisma.dealCadence.update({
			where: { id: cadence.id },
			data: { doneSteps: done, status: "DONE", endedAt: new Date(), endedReason: "Todos os toques feitos" },
		});
		await logSystem(cadence.dealId, `Cadência concluída sem resposta: ${def.name}`, user?.id ?? null);
		notifySafely([cadence.deal.ownerId], {
			type: "CADENCE_FINISHED",
			title: `${cadence.deal.company.name}: cadência "${def.name}" terminou sem resposta`,
			body:
				cadence.key === "PROPOSAL"
					? "Sem retorno após a proposta. Avalie declinar (motivo: sem retorno) ou colocar em stand by."
					: "Defina o próximo passo: outra cadência, stand by ou declinar.",
			dealId: cadence.dealId,
			actorId: user?.id,
		});
		return;
	}
	await prisma.dealCadence.update({
		where: { id: cadence.id },
		data: { doneSteps: done, pausedUntil: null, pausedReason: null },
	});
	await createTouch(
		cadence,
		done,
		new Date(),
		touch.assigneeId ?? cadence.deal.ownerId,
		user?.id ?? touch.assigneeId ?? "",
	);
	if (skipped) await logSystem(cadence.dealId, `Toque pulado: ${def.steps[cadence.doneSteps].title}`, user?.id ?? null);
}

async function openTouch(cadenceId: string) {
	return prisma.activity.findFirst({ where: { cadenceId, completedAt: null }, orderBy: { createdAt: "desc" } });
}

export async function skipTouch(cadenceId: string, user: AuthUser) {
	const touch = await openTouch(cadenceId);
	if (!touch) throw new HttpError(409, "Não há toque em aberto");
	await prisma.activity.update({
		where: { id: touch.id },
		data: { completedAt: new Date(), body: [touch.body, "Pulado"].filter(Boolean).join("\n") },
	});
	await onTouchCompleted(touch.id, user, true);
}

export async function postponeTouch(cadenceId: string, dueAt: Date) {
	const touch = await openTouch(cadenceId);
	if (!touch) throw new HttpError(409, "Não há toque em aberto");
	return prisma.activity.update({ where: { id: touch.id }, data: { dueAt } });
}

const CONTACT_LABEL: Record<string, string> = {
	CALL: "ligação",
	WHATSAPP: "WhatsApp",
	EMAIL: "e-mail",
	MEETING: "reunião",
	FOLLOW_UP: "follow-up",
};
const shortDate = (date: Date) =>
	date.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });

/**
 * O vendedor registrou um contato direto com o cliente (fora da cadência): pausa a cadência ativa
 * e empurra o toque em aberto, para o cliente não receber o toque automático logo depois da conversa.
 */
export async function pauseForDirectContact(dealId: number, type: string, userId: string | null, now = new Date()) {
	const cadence = await activeCadence(dealId);
	if (!cadence) return null;
	const touch = await openTouch(cadence.id);
	const plan = pausePlan(now, touch?.dueAt ?? null, cadence.pausedUntil);
	const reason = `Contato direto (${CONTACT_LABEL[type] ?? "contato"})`;
	await prisma.dealCadence.update({
		where: { id: cadence.id },
		data: { pausedUntil: plan.until, pausedReason: reason },
	});
	if (touch) await prisma.activity.update({ where: { id: touch.id }, data: { dueAt: plan.dueAt } });
	if (!isPaused(cadence.pausedUntil, now))
		await logSystem(
			dealId,
			`Cadência pausada até ${shortDate(plan.until)}: houve ${CONTACT_LABEL[type] ?? "contato"} direto com o cliente`,
			userId,
			"Use Retomar na cadência para voltar antes.",
		);
	return plan;
}

/** Retoma a cadência pausada: o toque em aberto fica para agora. */
export async function resumeCadence(cadenceId: string, user: AuthUser) {
	const cadence = await prisma.dealCadence.findUnique({ where: { id: cadenceId } });
	if (!cadence) throw notFound("Cadência");
	if (cadence.status !== "ACTIVE") throw new HttpError(409, "Esta cadência já foi encerrada");
	const touch = await openTouch(cadence.id);
	const now = new Date();
	if (touch && (!touch.dueAt || touch.dueAt > now))
		await prisma.activity.update({ where: { id: touch.id }, data: { dueAt: now } });
	await logSystem(cadence.dealId, `Cadência retomada: ${cadenceByKey(cadence.key)?.name ?? cadence.key}`, user.id);
	return prisma.dealCadence.update({ where: { id: cadence.id }, data: { pausedUntil: null, pausedReason: null } });
}

export type RespondInput = {
	note?: string | null;
	nextStep: { title: string; dueAt: Date; type: "TASK" | "CALL" | "MEETING" | "FOLLOW_UP" | "EMAIL" | "WHATSAPP" };
};

/** O cliente respondeu: encerra a cadência e obriga a registrar o próximo passo. */
export async function respondCadence(cadenceId: string, input: RespondInput, user: AuthUser) {
	const cadence = await prisma.dealCadence.findUnique({
		where: { id: cadenceId },
		include: { deal: { select: { ownerId: true } } },
	});
	if (!cadence) throw notFound("Cadência");
	if (cadence.status !== "ACTIVE") throw new HttpError(409, "Esta cadência já foi encerrada");
	const now = new Date();
	await dropOpenTouches(cadence.id);
	await prisma.dealCadence.update({
		where: { id: cadence.id },
		data: { status: "RESPONDED", endedAt: now, endedReason: "Cliente respondeu" },
	});
	await prisma.activity.create({
		data: {
			dealId: cadence.dealId,
			type: "NOTE",
			title: "Cliente respondeu",
			body: input.note ?? null,
			authorId: user.id,
			completedAt: now,
		},
	});
	await prisma.activity.create({
		data: {
			dealId: cadence.dealId,
			type: input.nextStep.type,
			title: input.nextStep.title,
			dueAt: input.nextStep.dueAt,
			assigneeId: cadence.deal.ownerId ?? user.id,
			authorId: user.id,
		},
	});
	await prisma.deal.update({ where: { id: cadence.dealId }, data: { lastContactAt: now } });
}

export async function cancelCadence(cadenceId: string, user: AuthUser, reason?: string | null) {
	const cadence = await prisma.dealCadence.findUnique({ where: { id: cadenceId } });
	if (!cadence) throw notFound("Cadência");
	if (cadence.status !== "ACTIVE") return cadence;
	await dropOpenTouches(cadence.id);
	await logSystem(
		cadence.dealId,
		`Cadência cancelada: ${cadenceByKey(cadence.key)?.name ?? cadence.key}`,
		user.id,
		reason,
	);
	return prisma.dealCadence.update({
		where: { id: cadence.id },
		data: { status: "CANCELED", endedAt: new Date(), endedReason: reason ?? "Cancelada" },
	});
}

/** Eventos do negócio que encerram a cadência sozinhos (mudou de etapa, ganhou, declinou). */
export async function onDealEvent(
	dealId: number,
	event: { stage?: DealStage; status?: string },
	userId: string | null,
) {
	const cadence = await activeCadence(dealId);
	if (!cadence) return;
	let reason: string | null = null;
	if (event.status === "WON" || event.status === "DECLINED")
		reason = event.status === "WON" ? "Negócio ganho" : "Negócio declinado";
	else if (event.stage) {
		const index = STAGES.indexOf(event.stage);
		if (cadence.key === "FIRST_CONTACT" && index >= STAGES.indexOf("PRESENTATION")) reason = "Avançou de etapa";
		if (cadence.key === "PROPOSAL" && index >= STAGES.indexOf("CONTRACT")) reason = "Avançou para contrato";
		if (cadence.key === "NO_SHOW" && index >= STAGES.indexOf("PROPOSAL")) reason = "Avançou de etapa";
	}
	if (!reason) return;
	await dropOpenTouches(cadence.id);
	await prisma.dealCadence.update({
		where: { id: cadence.id },
		data: { status: "DONE", endedAt: new Date(), endedReason: reason },
	});
	await logSystem(dealId, `Cadência encerrada: ${cadenceByKey(cadence.key)?.name ?? cadence.key} (${reason})`, userId);
}

/** Qual cadência faz sentido agora (o vendedor confirma antes de iniciar). */
export function suggestCadence(deal: {
	stage: DealStage;
	status: string;
	proposalSentAt: Date | null;
	lastContactAt: Date | null;
	meetingAt: Date | null;
}) {
	if (deal.status === "STAND_BY") return "REACTIVATION";
	if (deal.status !== "OPEN") return null;
	if (deal.stage === "PROPOSAL" && deal.proposalSentAt) return "PROPOSAL";
	if ((deal.stage === "NEW_LEAD" || deal.stage === "PRE_SERVICE") && !deal.lastContactAt) return "FIRST_CONTACT";
	return null;
}

const firstName = (name?: string | null) => (name ? name.trim().split(/\s+/)[0] : "");

/** Mensagem do toque atual, montada agora com os dados do negócio. */
export async function touchMessage(cadenceId: string) {
	const cadence = await prisma.dealCadence.findUnique({
		where: { id: cadenceId },
		include: {
			deal: {
				select: {
					proposalSentAt: true,
					company: { select: { name: true } },
					service: { select: { name: true } },
					contact: { select: { name: true, phone: true, email: true } },
					owner: { select: { name: true } },
				},
			},
		},
	});
	if (!cadence) throw notFound("Cadência");
	const def = definition(cadence.key);
	const step = def.steps[Math.min(cadence.doneSteps, def.steps.length - 1)];
	const { deal } = cadence;
	const message = renderMessage(step.message, {
		contato: firstName(deal.contact?.name),
		empresa: deal.company.name,
		servico: deal.service.name,
		executivo: deal.owner?.name ?? "",
		proposta_enviada: deal.proposalSentAt?.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) ?? "",
	});
	return {
		channel: step.channel,
		title: step.title,
		message,
		phone: deal.contact?.phone ?? null,
		email: deal.contact?.email ?? null,
	};
}

export async function cadenceSummary(dealId: number) {
	const [deal, cadences] = await Promise.all([
		prisma.deal.findUnique({
			where: { id: dealId },
			select: { stage: true, status: true, proposalSentAt: true, lastContactAt: true, meetingAt: true },
		}),
		prisma.dealCadence.findMany({
			where: { dealId },
			orderBy: { startedAt: "desc" },
			include: {
				startedBy: { select: { id: true, name: true } },
				activities: {
					orderBy: { cadenceStep: "asc" },
					select: { id: true, title: true, type: true, dueAt: true, completedAt: true, cadenceStep: true, body: true },
				},
			},
		}),
	]);
	if (!deal) throw notFound("Negócio");
	const active = cadences.find((c) => c.status === "ACTIVE") ?? null;
	const withNames = cadences.map((c) => ({ ...c, name: cadenceByKey(c.key)?.name ?? c.key }));
	return {
		active: active ? withNames.find((c) => c.id === active.id) : null,
		history: withNames.filter((c) => c.status !== "ACTIVE"),
		suggestion: active ? null : suggestCadence(deal),
		definitions: CADENCES.map(({ key, name, description, steps }) => ({
			key,
			name,
			description,
			steps: steps.map((s) => ({ afterDays: s.afterDays, channel: s.channel, title: s.title })),
		})),
	};
}
