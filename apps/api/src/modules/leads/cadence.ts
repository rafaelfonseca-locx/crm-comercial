import type { Prisma } from "@prisma/client";
import { HttpError, notFound } from "../../lib/http.js";
import type { CadenceStep } from "../playbook/playbook.content.js";
import { fillTemplate, planCadence } from "../playbook/playbook.logic.js";
import { getCadenceTemplate, leadTemplateVars, loadSituation } from "../playbook/playbook.service.js";

type Tx = Prisma.TransactionClient;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** Toque no mesmo dia do anterior (ex.: "ligar se não respondeu em 1 hora"): vence 1 hora depois. */
const SAME_DAY_GAP_MS = HOUR_MS;
/** Depois do último toque, espera um dia antes de sugerir marcar como perdido. */
const FINISH_GRACE_MS = DAY_MS;

/**
 * Situação da cadência pelo que foi feito, não pelos dias corridos:
 * `done` toques feitos (ou pulados) de `total`. Termina sem resposta quando todos foram feitos
 * e o último já tem um dia.
 */
export function cadenceProgress(input: {
	startedAt: Date | null;
	done: number;
	total: number;
	lastDoneAt?: Date | null;
	now?: Date;
}) {
	if (!input.startedAt) return null;
	const total = Math.max(input.total, 0);
	const done = Math.min(Math.max(input.done, 0), total);
	const now = input.now ?? new Date();
	const allDone = total > 0 && done >= total;
	return {
		startedAt: input.startedAt,
		done,
		total,
		finished: allDone && (!input.lastDoneAt || now.getTime() - input.lastDoneAt.getTime() >= FINISH_GRACE_MS),
	};
}

/**
 * Quando vence o próximo toque, contado a partir do toque que acabou de ser feito
 * (e não do início): se o D2 foi feito no dia 4, o D5 fica para o dia 7.
 */
export function nextTouchDueAt(doneAt: Date, currentDay: number, nextDay: number) {
	const gapDays = nextDay - currentDay;
	if (gapDays <= 0) return new Date(doneAt.getTime() + SAME_DAY_GAP_MS);
	return new Date(doneAt.getTime() + gapDays * DAY_MS);
}

function touchTitle(day: number, step: CadenceStep) {
	return `Cadência D${day}: ${step.title}`;
}

/**
 * Inicia a cadência do playbook: a escolhida (key) ou a sugerida pela situação do lead.
 * - Contada do início: cria só o primeiro toque; o seguinte nasce quando este for feito ou pulado.
 * - Contada da reunião (anti-falta): cria todos os toques, porque as datas dependem da reunião.
 */
export async function startCadence(tx: Tx, leadId: number, userId: string, now = new Date(), key?: string | null) {
	const lead = await tx.lead.findUnique({
		where: { id: leadId },
		select: { status: true, kind: true, ownerId: true, cadenceStartedAt: true, owner: { select: { name: true } } },
	});
	if (!lead) throw notFound("Lead");
	if (lead.kind !== "PROSPECT") throw new HttpError(400, "Parceiros não entram em cadência");
	if (lead.status !== "OPEN") throw new HttpError(400, "Só leads em aberto podem entrar em cadência");
	if (lead.cadenceStartedAt) {
		throw new HttpError(409, "Este lead já está em cadência. Use Trocar para mudar de cadência.");
	}

	const situation = await loadSituation(tx, leadId, now);
	const template = await getCadenceTemplate(tx, key || situation.suggestion.key);
	if (!template || template.steps.length === 0) throw new HttpError(400, "Cadência não encontrada no playbook");
	if (template.anchor === "meeting" && !situation.nextMeetingAt) {
		throw new HttpError(400, "Agende a demonstração antes de iniciar a cadência anti-falta");
	}
	const touches = planCadence(template, now, situation.nextMeetingAt);
	const assigneeId = lead.ownerId ?? userId;
	const author = lead.owner ? null : await tx.user.findUnique({ where: { id: userId }, select: { name: true } });
	const vars = await leadTemplateVars(tx, leadId, author?.name);
	const created = template.anchor === "meeting" ? touches : touches.slice(0, 1);

	await tx.activity.createMany({
		data: created.map((touch) => ({
			leadId,
			type: "TASK" as const,
			title: `Cadência D${touch.cadenceDay}: ${touch.title}`,
			body: fillTemplate(touch.template, vars),
			dueAt: touch.dueAt,
			cadenceDay: touch.cadenceDay,
			metadata: { channel: touch.channel, template: touch.template, cadenceKey: template.key },
			assigneeId,
			authorId: userId,
		})),
	});
	await tx.activity.create({
		data: { leadId, type: "SYSTEM", title: `Cadência iniciada: ${template.name}`, authorId: userId },
	});
	await tx.lead.update({
		where: { id: leadId },
		data: {
			cadenceStartedAt: now,
			cadenceKey: template.key,
			cadenceDays: touches.map((t) => t.cadenceDay),
			cadenceStep: 0,
		},
	});
	return { assigneeId, name: template.name };
}

/**
 * Um toque da cadência terminou (feito ou pulado): avança o passo e, nas cadências contadas
 * do início, cria o próximo toque a partir de agora. Cadências antigas, que já têm todos os
 * toques criados, só avançam o passo.
 */
export async function advanceCadence(
	tx: Tx,
	leadId: number,
	finishedTask: { cadenceDay: number | null },
	now = new Date(),
) {
	const lead = await tx.lead.findUnique({
		where: { id: leadId },
		select: { cadenceStartedAt: true, cadenceKey: true, cadenceDays: true, cadenceStep: true, ownerId: true },
	});
	if (!lead?.cadenceStartedAt) return null;
	const step = lead.cadenceStep + 1;
	await tx.lead.update({ where: { id: leadId }, data: { cadenceStep: step } });

	const pending = await tx.activity.count({ where: { leadId, cadenceDay: { not: null }, completedAt: null } });
	if (pending > 0 || step >= lead.cadenceDays.length || !lead.cadenceKey) return null;
	const template = await getCadenceTemplate(tx, lead.cadenceKey);
	if (!template || template.anchor === "meeting") return null;
	const steps = [...template.steps].sort((a, b) => a.day - b.day);
	const next = steps[step];
	if (!next) return null;

	const currentDay = finishedTask.cadenceDay ?? lead.cadenceDays[step - 1] ?? 0;
	const nextDay = lead.cadenceDays[step] ?? next.day;
	const vars = await leadTemplateVars(tx, leadId);
	return tx.activity.create({
		data: {
			leadId,
			type: "TASK",
			title: touchTitle(nextDay, next),
			body: fillTemplate(next.message, vars),
			dueAt: nextTouchDueAt(now, currentDay, nextDay),
			cadenceDay: nextDay,
			metadata: { channel: next.channel, template: next.message, cadenceKey: template.key },
			assigneeId: lead.ownerId,
		},
	});
}

/** Encerra a cadência e apaga as tarefas que ainda não foram feitas. */
export async function endCadence(tx: Tx, leadId: number, userId: string | null, title: string | null) {
	const lead = await tx.lead.findUnique({ where: { id: leadId }, select: { cadenceStartedAt: true } });
	if (!lead?.cadenceStartedAt) return false;
	await tx.activity.deleteMany({ where: { leadId, cadenceDay: { not: null }, completedAt: null } });
	await tx.lead.update({
		where: { id: leadId },
		data: { cadenceStartedAt: null, cadenceKey: null, cadenceDays: [], cadenceStep: 0 },
	});
	if (title) await tx.activity.create({ data: { leadId, type: "SYSTEM", title, authorId: userId } });
	return true;
}
