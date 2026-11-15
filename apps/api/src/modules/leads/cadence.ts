import type { Prisma } from "@prisma/client";
import { HttpError, notFound } from "../../lib/http.js";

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

/** Tarefas da cadência: uma por dia (D0, D2, D5, D10), no mesmo horário do início. */
export function buildCadenceTasks(start: Date) {
	return CADENCE_DAYS.map((day) => ({
		cadenceDay: day,
		title: STEP_TITLES[day],
		dueAt: new Date(start.getTime() + day * DAY_MS),
	}));
}

/**
 * Situação da cadência no momento: em qual dia ela está e se já passou do D10
 * sem resposta (aí o CRM sugere marcar como perdido).
 */
export function cadenceProgress(startedAt: Date | null, now = new Date()) {
	if (!startedAt) return null;
	const elapsedDays = (now.getTime() - startedAt.getTime()) / DAY_MS;
	const step = [...CADENCE_DAYS].reverse().find((day) => elapsedDays >= day) ?? 0;
	return {
		startedAt,
		step,
		lastStep: LAST_DAY,
		// Sem resposta depois do D10: passou o dia inteiro do último contato
		finished: elapsedDays >= LAST_DAY + 1,
	};
}

/** Inicia a cadência: cria as 4 tarefas para o responsável (ou para quem iniciou, se não houver). */
export async function startCadence(tx: Tx, leadId: number, userId: string, now = new Date()) {
	const lead = await tx.lead.findUnique({
		where: { id: leadId },
		select: { status: true, kind: true, ownerId: true, cadenceStartedAt: true },
	});
	if (!lead) throw notFound("Lead");
	if (lead.kind !== "PROSPECT") throw new HttpError(400, "Parceiros não entram em cadência");
	if (lead.status !== "OPEN") throw new HttpError(400, "Só leads em aberto podem entrar em cadência");
	if (lead.cadenceStartedAt) throw new HttpError(409, "Este lead já está em cadência");
	const assigneeId = lead.ownerId ?? userId;
	await tx.activity.createMany({
		data: buildCadenceTasks(now).map((task) => ({
			leadId,
			type: "TASK" as const,
			title: task.title,
			dueAt: task.dueAt,
			cadenceDay: task.cadenceDay,
			assigneeId,
			authorId: userId,
		})),
	});
	await tx.activity.create({
		data: { leadId, type: "SYSTEM", title: "Cadência de retomada D0/D2/D5/D10 iniciada", authorId: userId },
	});
	await tx.lead.update({ where: { id: leadId }, data: { cadenceStartedAt: now } });
	return assigneeId;
}

/** Encerra a cadência e apaga as tarefas que ainda não foram feitas. */
export async function endCadence(tx: Tx, leadId: number, userId: string | null, title: string | null) {
	const lead = await tx.lead.findUnique({ where: { id: leadId }, select: { cadenceStartedAt: true } });
	if (!lead?.cadenceStartedAt) return false;
	await tx.activity.deleteMany({ where: { leadId, cadenceDay: { not: null }, completedAt: null } });
	await tx.lead.update({ where: { id: leadId }, data: { cadenceStartedAt: null } });
	if (title) await tx.activity.create({ data: { leadId, type: "SYSTEM", title, authorId: userId } });
	return true;
}
