import { prisma } from "../../lib/prisma.js";
import { notify } from "../notifications/notifications.service.js";
import { fetchMeetTranscript, hasGoogle } from "./google.service.js";
import { summarizeTranscript } from "./summary.js";

const MINUTE = 60 * 1000;

/** Busca a transcrição de uma reunião do Meet e gera o resumo. Devolve o status da busca. */
export async function syncMeetingTranscript(activityId: string) {
	const meeting = await prisma.activity.findUnique({
		where: { id: activityId },
		include: {
			deal: {
				select: {
					id: true,
					ownerId: true,
					company: { select: { name: true } },
					service: { select: { name: true } },
				},
			},
		},
	});
	if (!meeting?.meetingCode) return { status: "no-meeting-code" as const };
	const userId = (await hasGoogle(meeting.assigneeId))
		? meeting.assigneeId
		: (await hasGoogle(meeting.deal.ownerId))
			? meeting.deal.ownerId
			: null;
	if (!userId) return { status: "no-google" as const };

	const result = await fetchMeetTranscript(userId, meeting.meetingCode);
	await prisma.activity.update({ where: { id: meeting.id }, data: { transcriptCheckedAt: new Date() } });
	if (result.status !== "ready") return { status: result.status };

	const aiSummary = await summarizeTranscript(result.text, {
		companyName: meeting.deal.company.name,
		serviceName: meeting.deal.service.name,
	});
	const completedAt = meeting.completedAt ?? new Date();
	await prisma.activity.update({
		where: { id: meeting.id },
		data: { transcript: result.text, aiSummary: aiSummary ?? meeting.aiSummary, completedAt },
	});
	await prisma.deal.update({ where: { id: meeting.deal.id }, data: { lastContactAt: completedAt } });
	await notify([meeting.assigneeId, meeting.deal.ownerId], {
		type: "TRANSCRIPT",
		title: `Transcrição pronta: ${meeting.deal.company.name} · ${meeting.deal.service.name}`,
		body: aiSummary ? "O resumo da reunião já está no histórico do negócio." : "A transcrição já está no negócio.",
		dealId: meeting.deal.id,
		dedupeKey: `transcript:${meeting.id}`,
	});
	return { status: "ready" as const };
}

/** Tarefa periódica: reuniões do Meet que acabaram nos últimos 3 dias e ainda não têm transcrição. */
export async function syncPendingTranscripts(now = new Date()) {
	const meetings = await prisma.activity.findMany({
		where: {
			type: "MEETING",
			meetingCode: { not: null },
			transcript: null,
			dueAt: { gte: new Date(now.getTime() - 3 * 24 * 60 * MINUTE), lte: new Date(now.getTime() - 20 * MINUTE) },
			OR: [{ transcriptCheckedAt: null }, { transcriptCheckedAt: { lt: new Date(now.getTime() - 15 * MINUTE) } }],
		},
		select: { id: true },
		take: 20,
	});
	for (const meeting of meetings) {
		try {
			await syncMeetingTranscript(meeting.id);
		} catch (error) {
			console.error("Falha ao buscar transcrição:", error instanceof Error ? error.message : error);
		}
	}
}
