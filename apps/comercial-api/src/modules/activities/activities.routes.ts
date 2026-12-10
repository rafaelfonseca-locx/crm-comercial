import { Router } from "express";
import { z } from "zod";
import type { ActivityType, Prisma } from "../../lib/db.js";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { isManager } from "../../middlewares/auth.js";
import { onTouchCompleted, pauseForDirectContact } from "../cadences/cadence.service.js";
import { dealTitle } from "../deals/deals.service.js";
import { createCalendarEvent, deleteCalendarEvent, hasGoogle, updateCalendarEvent } from "../google/google.service.js";
import { notifySafely } from "../notifications/notifications.service.js";

export const activitiesRouter = Router();

const TYPES = ["NOTE", "CALL", "EMAIL", "WHATSAPP", "MEETING", "FOLLOW_UP", "TASK"] as const;
/** Tipos que contam como contato com o cliente (alimentam "último contato"). */
const CONTACT_TYPES: ActivityType[] = ["CALL", "EMAIL", "WHATSAPP", "MEETING", "FOLLOW_UP"];

const activityInclude = {
	author: { select: { id: true, name: true, color: true } },
	assignee: { select: { id: true, name: true, color: true } },
} satisfies Prisma.ActivityInclude;

const createSchema = z.object({
	type: z.enum(TYPES, { required_error: "Escolha o tipo" }),
	title: z
		.string()
		.trim()
		.max(200)
		.nullish()
		.transform((v) => v || null),
	body: z
		.string()
		.trim()
		.max(20000)
		.nullish()
		.transform((v) => v || null),
	dueAt: z.coerce.date().nullish(),
	assigneeId: z.string().nullish(),
	completed: z.boolean().optional(),
	meetingChannel: z.enum(["ONLINE", "IN_PERSON"]).nullish(),
	meetingKind: z.enum(["PRESENTATION", "ALIGNMENT", "NEGOTIATION", "KICKOFF", "FOLLOW_UP", "OTHER"]).nullish(),
	durationMin: z.coerce.number().int().min(5).max(600).nullish(),
	meetingUrl: z.string().trim().url("Link inválido").nullish().or(z.literal("")),
	/** Cria o evento no Google Agenda (com Meet, se online) de quem conduz a reunião */
	syncGoogle: z.boolean().optional(),
});

const updateSchema = createSchema
	.omit({ type: true, syncGoogle: true })
	.partial()
	.extend({
		/** Reunião: o cliente não apareceu (fecha a reunião sem contar como realizada) */ noShow: z.boolean().optional(),
	});

/** Datas automáticas do negócio (T12) a partir das atividades. */
async function applyDealDates(activity: {
	dealId: number;
	type: ActivityType;
	dueAt: Date | null;
	completedAt: Date | null;
	meetingKind: string | null;
	noShow?: boolean;
}) {
	const data: Prisma.DealUpdateInput = {};
	const when = activity.completedAt ?? activity.dueAt;
	if (activity.type === "MEETING" && activity.dueAt) {
		data.meetingAt = activity.dueAt;
		if (activity.meetingKind === "KICKOFF") data.kickoffAt = activity.dueAt;
	}
	if (activity.type === "FOLLOW_UP" && activity.completedAt) data.lastFollowUpAt = activity.completedAt;
	if (CONTACT_TYPES.includes(activity.type) && activity.completedAt && !activity.noShow) data.lastContactAt = when;
	if (Object.keys(data).length) await prisma.deal.update({ where: { id: activity.dealId }, data });
}

activitiesRouter.get("/deals/:id/activities", async (req, res) => {
	const activities = await prisma.activity.findMany({
		where: { dealId: Number(req.params.id) },
		include: activityInclude,
		orderBy: [{ createdAt: "desc" }],
	});
	return ok(res, activities, activities.length);
});

activitiesRouter.post("/deals/:id/activities", async (req, res) => {
	const dealId = Number(req.params.id);
	const { syncGoogle, completed, meetingUrl, ...body } = parse(createSchema, req.body);
	const deal = await prisma.deal.findUnique({
		where: { id: dealId },
		include: {
			company: { select: { name: true } },
			service: { select: { name: true } },
			contact: { select: { email: true } },
		},
	});
	if (!deal) throw notFound("Negócio");
	if ((body.type === "MEETING" || body.type === "TASK" || body.type === "FOLLOW_UP") && !body.dueAt && !completed)
		throw new HttpError(400, "Informe a data");
	// Registro de algo que já aconteceu (anotação, ligação feita) nasce concluído
	const isLog = completed ?? (!body.dueAt && body.type !== "TASK");
	const assigneeId = body.assigneeId ?? (body.dueAt ? (deal.ownerId ?? req.user.id) : null);

	let google: { eventId: string; meetingUrl: string | null; meetingCode: string | null } | null = null;
	if (body.type === "MEETING" && syncGoogle && body.dueAt) {
		const organizer = assigneeId ?? req.user.id;
		if (!(await hasGoogle(organizer)))
			throw new HttpError(400, "Quem conduz a reunião precisa conectar o Google em Preferências");
		google = await createCalendarEvent(organizer, {
			summary: body.title ?? `Reunião LocX · ${dealTitle(deal)}`,
			description: body.body ?? undefined,
			start: body.dueAt,
			durationMin: body.durationMin ?? 60,
			attendeeEmail: deal.contact?.email,
			withMeet: body.meetingChannel !== "IN_PERSON",
		});
	}

	const activity = await prisma.activity.create({
		data: {
			...body,
			dealId,
			assigneeId,
			authorId: req.user.id,
			completedAt: isLog ? new Date() : null,
			meetingUrl: google?.meetingUrl ?? (meetingUrl || null),
			meetingCode: google?.meetingCode ?? null,
			googleEventId: google?.eventId ?? null,
		},
		include: activityInclude,
	});
	await applyDealDates(activity);
	// Conversa direta com o cliente (fora da cadência): pausa a cadência para não atropelar a conversa
	if (isLog && CONTACT_TYPES.includes(activity.type)) await pauseForDirectContact(dealId, activity.type, req.user.id);
	if (assigneeId && assigneeId !== req.user.id && activity.dueAt) {
		notifySafely([assigneeId], {
			type: "TASK_ASSIGNED",
			title: `${req.user.name} atribuiu a você: ${activity.title ?? "nova tarefa"}`,
			body: dealTitle(deal),
			dealId,
			actorId: req.user.id,
		});
	}
	return ok(res, activity, undefined, 201);
});

async function loadEditable(id: string, user: Express.Request["user"]) {
	const activity = await prisma.activity.findUnique({ where: { id } });
	if (!activity) throw notFound("Atividade");
	if (activity.type === "STAGE_CHANGE" || activity.type === "SYSTEM")
		throw new HttpError(400, "Registros automáticos não podem ser alterados");
	const allowed = isManager(user) || [activity.authorId, activity.assigneeId].includes(user.id);
	if (!allowed) throw new HttpError(403, "Só quem criou, o responsável ou a gestão alteram esta atividade");
	return activity;
}

activitiesRouter.patch("/activities/:id", async (req, res) => {
	const current = await loadEditable(req.params.id, req.user);
	const { completed, meetingUrl, noShow, ...body } = parse(updateSchema, req.body);
	const data: Prisma.ActivityUncheckedUpdateInput = { ...body };
	if (meetingUrl !== undefined) data.meetingUrl = meetingUrl || null;
	if (completed !== undefined) {
		data.completedAt = completed ? (current.completedAt ?? new Date()) : null;
		if (!completed) data.noShow = false;
	}
	if (noShow !== undefined && current.type === "MEETING") {
		data.noShow = noShow;
		data.completedAt = noShow ? (current.completedAt ?? new Date()) : null;
	}
	// Reunião com a data mudada conta como reagendada (painel de reuniões)
	if (
		current.type === "MEETING" &&
		body.dueAt &&
		current.dueAt &&
		new Date(body.dueAt).getTime() !== current.dueAt.getTime()
	)
		data.rescheduledCount = { increment: 1 };
	const activity = await prisma.activity.update({ where: { id: current.id }, data, include: activityInclude });
	if (current.googleEventId && (body.dueAt || body.title) && current.assigneeId) {
		await updateCalendarEvent(current.assigneeId, current.googleEventId, {
			summary: body.title ?? undefined,
			start: body.dueAt ?? undefined,
			durationMin: activity.durationMin ?? 60,
		}).catch((error) => console.error("Falha ao atualizar o evento no Google:", error));
	}
	await applyDealDates(activity);
	if (completed && !current.completedAt && current.cadenceId) await onTouchCompleted(current.id, req.user);
	return ok(res, activity);
});

activitiesRouter.delete("/activities/:id", async (req, res) => {
	const current = await loadEditable(req.params.id, req.user);
	if (current.googleEventId && current.assigneeId) {
		await deleteCalendarEvent(current.assigneeId, current.googleEventId).catch((error) =>
			console.error("Falha ao cancelar o evento no Google:", error),
		);
	}
	await prisma.activity.delete({ where: { id: current.id } });
	return ok(res, { ok: true });
});

/** Agenda: tarefas e reuniões pendentes (atrasadas, hoje e próximas) e reuniões recentes. */
activitiesRouter.get("/agenda", async (req, res) => {
	const userId = req.query.userId && isManager(req.user) ? String(req.query.userId) : req.user.id;
	const all = req.query.scope === "all" && isManager(req.user);
	const activities = await prisma.activity.findMany({
		where: {
			...(all ? {} : { assigneeId: userId }),
			dueAt: { not: null, lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) },
			completedAt: null,
			deal: { status: { in: ["OPEN", "STAND_BY"] } },
		},
		include: {
			...activityInclude,
			deal: {
				select: {
					id: true,
					stage: true,
					company: { select: { id: true, name: true } },
					service: { select: { id: true, name: true } },
				},
			},
		},
		orderBy: { dueAt: "asc" },
		take: 300,
	});
	return ok(res, activities, activities.length);
});
