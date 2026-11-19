import type { Prisma } from "@prisma/client";
import { HttpError, notFound } from "../../lib/http.js";
import { fillTemplate, planCadence } from "../playbook/playbook.logic.js";
import { getCadenceTemplate, leadTemplateVars, loadSituation } from "../playbook/playbook.service.js";

type Tx = Prisma.TransactionClient;

/** Dias da cadência de retomada, contados a partir do início. */
export const CADENCE_DAYS = [0, 2, 5, 10] as const;
const LAST_DAY = CADENCE_DAYS[CADENCE_DAYS.length - 1];
const DAY_MS = 24 * 60 * 60 * 1000;

const STEP_TITLES: Record<(typeof CADENCE_DAYS)[number], string> = {
	0: "Cadência D0: primeiro contato de retomada",
	2: "Cadência D2: novo contato",
	5: "Cadência D5: novo contato",
	10: "Cadência D10: último contato",
};

/** Tarefas da retomada D0/D2/D5/D10: uma por dia, no mesmo horário do início. */
export function buildCadenceTasks(start: Date) {
	return CADENCE_DAYS.map((day) => ({
		cadenceDay: day,
		title: STEP_TITLES[day],
		dueAt: new Date(start.getTime() + day * DAY_MS),
	}));
}

/**
 * Situação da cadência no momento: em qual dia ela está e se já passou do último
 * toque sem resposta (aí o CRM sugere marcar como perdido).
 * `days` são os dias dos toques contados do início (padrão: D0/D2/D5/D10).
 */
export function cadenceProgress(startedAt: Date | null, now = new Date(), days: readonly number[] = CADENCE_DAYS) {
	if (!startedAt) return null;
	const sorted = [...new Set(days.length > 0 ? days : CADENCE_DAYS)].sort((a, b) => a - b);
	const lastStep = sorted[sorted.length - 1] ?? LAST_DAY;
	const elapsedDays = (now.getTime() - startedAt.getTime()) / DAY_MS;
	const step = [...sorted].reverse().find((day) => elapsedDays >= day) ?? sorted[0] ?? 0;
	return {
		startedAt,
		step,
		lastStep,
		// Sem resposta depois do último toque: passou o dia inteiro do último contato
		finished: elapsedDays >= lastStep + 1,
	};
}

/**
 * Inicia a cadência do playbook: a escolhida (key) ou a sugerida pela situação do lead.
 * Cria uma tarefa por toque para o responsável (ou para quem iniciou, se não houver).
 */
export async function startCadence(tx: Tx, leadId: number, userId: string, now = new Date(), key?: string | null) {
	const lead = await tx.lead.findUnique({
		where: { id: leadId },
		select: { status: true, kind: true, ownerId: true, cadenceStartedAt: true, owner: { select: { name: true } } },
	});
	if (!lead) throw notFound("Lead");
	if (lead.kind !== "PROSPECT") throw new HttpError(400, "Parceiros não entram em cadência");
	if (lead.status !== "OPEN") throw new HttpError(400, "Só leads em aberto podem entrar em cadência");
	if (lead.cadenceStartedAt) throw new HttpError(409, "Este lead já está em cadência");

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

	await tx.activity.createMany({
		data: touches.map((touch) => ({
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
		data: { cadenceStartedAt: now, cadenceKey: template.key, cadenceDays: touches.map((t) => t.cadenceDay) },
	});
	return { assigneeId, name: template.name };
}

/** Encerra a cadência e apaga as tarefas que ainda não foram feitas. */
export async function endCadence(tx: Tx, leadId: number, userId: string | null, title: string | null) {
	const lead = await tx.lead.findUnique({ where: { id: leadId }, select: { cadenceStartedAt: true } });
	if (!lead?.cadenceStartedAt) return false;
	await tx.activity.deleteMany({ where: { leadId, cadenceDay: { not: null }, completedAt: null } });
	await tx.lead.update({ where: { id: leadId }, data: { cadenceStartedAt: null, cadenceKey: null, cadenceDays: [] } });
	if (title) await tx.activity.create({ data: { leadId, type: "SYSTEM", title, authorId: userId } });
	return true;
}
