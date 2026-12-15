import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";
import { localWeekKey } from "../../lib/time.js";
import { NO_CONTACT_DAYS, STALLED_DAYS } from "../dashboard/metrics.js";
import { STAGE_LABELS } from "../deals/stage-rules.js";
import { notify } from "./notifications.service.js";

/**
 * Tarefas agendadas do CRM comercial (M10). Rodam dentro do processo da API: produção precisa de instância única.
 */

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const formatTime = (date: Date) =>
	date.toLocaleTimeString("pt-BR", { timeZone: env.APP_TIMEZONE, hour: "2-digit", minute: "2-digit" });
const formatDay = (date: Date) =>
	date.toLocaleDateString("pt-BR", { timeZone: env.APP_TIMEZONE, day: "2-digit", month: "2-digit" });

const dealSelect = {
	id: true,
	ownerId: true,
	company: { select: { name: true } },
	service: { select: { name: true } },
} as const;
const dealName = (deal: { company: { name: string }; service: { name: string } }) =>
	`${deal.company.name} · ${deal.service.name}`;

export async function notifyMeetingsSoon(now = new Date()) {
	const meetings = await prisma.activity.findMany({
		where: {
			type: "MEETING",
			completedAt: null,
			assigneeId: { not: null },
			dueAt: { gte: now, lte: new Date(now.getTime() + 15 * MINUTE) },
		},
		include: { deal: { select: dealSelect } },
	});
	for (const meeting of meetings) {
		if (!meeting.dueAt) continue;
		await notify([meeting.assigneeId], {
			type: "MEETING_SOON",
			title: `Reunião às ${formatTime(meeting.dueAt)}: ${dealName(meeting.deal)}`,
			body: meeting.meetingUrl ? `Link: ${meeting.meetingUrl}` : meeting.title,
			dealId: meeting.dealId,
			dedupeKey: `meeting-soon:${meeting.id}:${meeting.dueAt.toISOString()}`,
		});
	}
}

/** Tarefa atrasada e lembrete de FUP (no horário marcado). */
export async function notifyDueActivities(now = new Date()) {
	const activities = await prisma.activity.findMany({
		where: {
			type: { in: ["TASK", "FOLLOW_UP", "CALL", "EMAIL", "WHATSAPP"] },
			completedAt: null,
			assigneeId: { not: null },
			dueAt: { lt: now, gte: new Date(now.getTime() - DAY) },
		},
		include: { deal: { select: dealSelect } },
	});
	for (const activity of activities) {
		if (!activity.dueAt) continue;
		const isFollowUp = activity.type === "FOLLOW_UP";
		await notify([activity.assigneeId], {
			type: isFollowUp ? "FOLLOW_UP_DUE" : "TASK_OVERDUE",
			title: isFollowUp ? `Hora do FUP: ${dealName(activity.deal)}` : `Tarefa atrasada: ${activity.title ?? "Tarefa"}`,
			body: isFollowUp ? activity.title : dealName(activity.deal),
			dealId: activity.dealId,
			dedupeKey: `due:${activity.id}:${activity.dueAt.toISOString()}`,
		});
	}
}

/** Proposta enviada que vence em até 3 dias (validade de 30 dias). */
export async function notifyProposalsExpiring(now = new Date()) {
	const proposals = await prisma.proposal.findMany({
		where: {
			status: "SENT",
			validUntil: { gte: now, lte: new Date(now.getTime() + 3 * DAY) },
			deal: { status: "OPEN" },
		},
		include: { deal: { select: dealSelect } },
	});
	for (const proposal of proposals) {
		if (!proposal.validUntil) continue;
		await notify([proposal.deal.ownerId], {
			type: "PROPOSAL_EXPIRING",
			title: `Proposta vence ${formatDay(proposal.validUntil)}: ${dealName(proposal.deal)}`,
			body: "Faça o FUP ou renove a proposta antes do vencimento.",
			dealId: proposal.dealId,
			dedupeKey: `proposal-expiring:${proposal.id}:${proposal.validUntil.toISOString()}`,
		});
	}
}

/** Negócio sem contato há 7 dias ou mais: um aviso por semana para o responsável. */
export async function notifyIdleDeals(now = new Date()) {
	const limit = new Date(now.getTime() - NO_CONTACT_DAYS * DAY);
	const deals = await prisma.deal.findMany({
		where: {
			status: "OPEN",
			ownerId: { not: null },
			OR: [{ lastContactAt: { lt: limit } }, { lastContactAt: null, createdAt: { lt: limit } }],
		},
		select: { ...dealSelect, lastContactAt: true, createdAt: true },
	});
	const week = localWeekKey(now, env.APP_TIMEZONE);
	for (const deal of deals) {
		const since = deal.lastContactAt ?? deal.createdAt;
		await notify([deal.ownerId], {
			type: "DEAL_IDLE",
			title: `Sem contato há ${Math.floor((now.getTime() - since.getTime()) / DAY)} dias: ${dealName(deal)}`,
			body: "Registre uma ligação, e-mail, WhatsApp ou reunião para manter o negócio vivo.",
			dealId: deal.id,
			dedupeKey: `idle:${deal.id}:${week}`,
		});
	}
}

/**
 * Negócio parado na etapa além do prazo (mesma régua do painel) ou sem próximo passo agendado:
 * um aviso por semana para o responsável, para ele se acompanhar sem esperar a cobrança.
 */
export async function notifyStalledDeals(now = new Date()) {
	const deals = await prisma.deal.findMany({
		where: { status: "OPEN", ownerId: { not: null } },
		select: {
			...dealSelect,
			stage: true,
			stageChangedAt: true,
			activities: { where: { completedAt: null, dueAt: { gte: now } }, select: { id: true }, take: 1 },
		},
	});
	const week = localWeekKey(now, env.APP_TIMEZONE);
	for (const deal of deals) {
		const days = Math.floor((now.getTime() - deal.stageChangedAt.getTime()) / DAY);
		if (days >= STALLED_DAYS[deal.stage])
			await notify([deal.ownerId], {
				type: "DEAL_STALLED",
				title: `Parado há ${days} dias em ${STAGE_LABELS[deal.stage]}: ${dealName(deal)}`,
				body: `O prazo da etapa é de ${STALLED_DAYS[deal.stage]} dias. Avance, coloque em stand by ou decline.`,
				dealId: deal.id,
				dedupeKey: `stalled:${deal.id}:${week}`,
			});
		if (!deal.activities.length && deal.stage !== "NEW_LEAD")
			await notify([deal.ownerId], {
				type: "NO_NEXT_STEP",
				title: `Sem próximo passo: ${dealName(deal)}`,
				body: "Agende uma tarefa, FUP ou reunião para o negócio não esfriar.",
				dealId: deal.id,
				dedupeKey: `no-next-step:${deal.id}:${week}`,
			});
	}
}

type Job = { name: string; everyMs: number; run: () => Promise<void> };
const extraJobs: Job[] = [];

export function registerJob(job: Job) {
	extraJobs.push(job);
}

export function startScheduler() {
	const jobs: Job[] = [
		{ name: "reuniões em breve", everyMs: MINUTE, run: () => notifyMeetingsSoon() },
		{ name: "tarefas e FUPs", everyMs: 5 * MINUTE, run: () => notifyDueActivities() },
		{ name: "propostas vencendo", everyMs: HOUR, run: () => notifyProposalsExpiring() },
		{ name: "negócios sem contato", everyMs: 6 * HOUR, run: () => notifyIdleDeals() },
		{ name: "negócios parados e sem próximo passo", everyMs: 6 * HOUR, run: () => notifyStalledDeals() },
		...extraJobs,
	];
	for (const job of jobs) {
		let running = false;
		const tick = async () => {
			if (running) return;
			running = true;
			try {
				await job.run();
			} catch (error) {
				console.error(`Falha na tarefa agendada "${job.name}":`, error instanceof Error ? error.message : error);
			} finally {
				running = false;
			}
		};
		setTimeout(tick, 5000);
		setInterval(tick, job.everyMs);
	}
}
