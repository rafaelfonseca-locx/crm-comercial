import { Router } from "express";
import { z } from "zod";
import type { AuthUser } from "../../lib/auth.js";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { getMarker, setMarker } from "../../lib/settings.js";
import { localMonthKey, startOfLocalDay, zonedParts } from "../../lib/time.js";
import { notifySafely } from "../notifications/notifications.service.js";

/** Trial do Sistema LocX RE (T30): 7 a 10 dias, com roteiro D0, D1, D2 e conversa de fechamento. */
export const trialsRouter = Router();

const DAY = 24 * 60 * 60 * 1000;

/** Roteiro do trial: cada toque vira uma tarefa para o responsável. `day` conta a partir do início. */
export const TRIAL_SCRIPT = [
	{
		day: 0,
		type: "CALL" as const,
		title: "Trial D0: enviar acesso e fazer o onboarding",
		body: "Criar os usuários, enviar o acesso e mostrar o cadastro do primeiro imóvel e contrato.",
	},
	{
		day: 1,
		type: "WHATSAPP" as const,
		title: "Trial D1: conseguiu acessar?",
		body: "Confirmar o acesso, tirar dúvidas e combinar o que o cliente quer testar.",
	},
	{
		day: 2,
		type: "MEETING" as const,
		title: "Trial D2: roteiro guiado",
		body: "Mostrar alertas de vencimento e reajuste, documentos, painel e relatórios com os dados do cliente.",
	},
];

const trialTasks = (start: Date, end: Date) => [
	...TRIAL_SCRIPT.map((step) => ({ ...step, dueAt: new Date(start.getTime() + step.day * DAY) })),
	{
		type: "MEETING" as const,
		title: "Trial: conversa de fechamento",
		body: "Rever o que o cliente testou, responder objeções e apresentar a proposta final.",
		dueAt: new Date(end.getTime() - DAY),
	},
];

async function createTrial(dealId: number, input: { startsAt?: Date | null; days: number }, user: AuthUser) {
	const deal = await prisma.deal.findUnique({
		where: { id: dealId },
		select: { id: true, ownerId: true, trial: true },
	});
	if (!deal) throw notFound("Negócio");
	if (deal.trial && deal.trial.status === "ACTIVE")
		throw new HttpError(409, "Este negócio já tem um trial em andamento");
	const startsAt = input.startsAt ?? new Date();
	const endsAt = new Date(startsAt.getTime() + input.days * DAY);
	const data = { startsAt, endsAt, status: "ACTIVE" as const, accessed: false, accessedAt: null, notes: null };
	const trial = deal.trial
		? await prisma.dealTrial.update({ where: { id: deal.trial.id }, data })
		: await prisma.dealTrial.create({ data: { ...data, dealId } });
	await prisma.activity.createMany({
		data: trialTasks(startsAt, endsAt).map((t) => ({
			dealId,
			type: t.type,
			title: t.title,
			body: t.body,
			dueAt: t.dueAt,
			assigneeId: deal.ownerId ?? user.id,
			authorId: user.id,
		})),
	});
	await prisma.activity.create({
		data: {
			dealId,
			type: "SYSTEM",
			title: `Trial iniciado (${input.days} dias, até ${endsAt.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })})`,
			authorId: user.id,
			completedAt: new Date(),
		},
	});
	return trial;
}

trialsRouter.get("/deals/:id/trial", async (req, res) => {
	const trial = await prisma.dealTrial.findUnique({ where: { dealId: Number(req.params.id) } });
	return ok(res, trial);
});

trialsRouter.post("/deals/:id/trial", async (req, res) => {
	const body = parse(
		z.object({ startsAt: z.coerce.date().nullish(), days: z.coerce.number().int().min(5).max(15).default(7) }),
		req.body,
	);
	return ok(res, await createTrial(Number(req.params.id), body, req.user), undefined, 201);
});

const STATUS = ["ACTIVE", "CONVERTED", "NOT_CONVERTED", "CANCELED"] as const;

trialsRouter.patch("/trials/:id", async (req, res) => {
	const body = parse(
		z.object({
			accessed: z.boolean().optional(),
			usersCount: z.coerce.number().int().min(0).nullish(),
			endsAt: z.coerce.date().optional(),
			status: z.enum(STATUS).optional(),
			notes: z
				.string()
				.trim()
				.max(4000)
				.nullish()
				.transform((v) => v || null),
		}),
		req.body,
	);
	const id = Number(req.params.id);
	const current = await prisma.dealTrial.findUnique({ where: { id } });
	if (!current) throw notFound("Trial");
	const trial = await prisma.dealTrial.update({
		where: { id },
		data: {
			...body,
			...(body.accessed && !current.accessed ? { accessedAt: new Date() } : {}),
			...(body.accessed === false ? { accessedAt: null } : {}),
		},
	});
	const labels: Record<string, string> = {
		CONVERTED: "Trial convertido em venda",
		NOT_CONVERTED: "Trial não converteu",
		CANCELED: "Trial cancelado",
		ACTIVE: "Trial retomado",
	};
	if (body.status && body.status !== current.status)
		await prisma.activity.create({
			data: {
				dealId: current.dealId,
				type: "SYSTEM",
				title: labels[body.status],
				body: body.notes ?? null,
				authorId: req.user.id,
				completedAt: new Date(),
			},
		});
	if (body.endsAt && body.endsAt.getTime() !== current.endsAt.getTime())
		await prisma.activity.create({
			data: {
				dealId: current.dealId,
				type: "SYSTEM",
				title: `Trial prorrogado até ${body.endsAt.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`,
				authorId: req.user.id,
				completedAt: new Date(),
			},
		});
	return ok(res, trial);
});

/** Trials em andamento (para o painel e a lista). */
trialsRouter.get("/trials", async (_req, res) => {
	const trials = await prisma.dealTrial.findMany({
		where: { status: "ACTIVE" },
		orderBy: { endsAt: "asc" },
		include: {
			deal: {
				select: {
					id: true,
					company: { select: { name: true } },
					service: { select: { name: true } },
					owner: { select: { id: true, name: true, color: true } },
				},
			},
		},
	});
	return ok(res, trials);
});

/** Uma vez por dia (após 8h): avisa trials que terminam amanhã e os que já acabaram sem resultado. */
export async function trialRemindersJob(now = new Date()) {
	if (zonedParts(now).hour < 8) return;
	const key = `trials:${localMonthKey(now)}-${zonedParts(now).day}`;
	if (await getMarker(key)) return;
	await setMarker(key, now.toISOString());
	const today = startOfLocalDay(now);
	const trials = await prisma.dealTrial.findMany({
		where: { status: "ACTIVE", endsAt: { lt: new Date(today.getTime() + 2 * DAY) } },
		include: { deal: { select: { id: true, ownerId: true, company: { select: { name: true } } } } },
	});
	for (const trial of trials) {
		const ended = trial.endsAt.getTime() < today.getTime();
		notifySafely([trial.deal.ownerId], {
			type: "TRIAL_ENDING",
			title: ended
				? `Trial de ${trial.deal.company.name} terminou: registre o resultado`
				: `Trial de ${trial.deal.company.name} termina em breve`,
			body: trial.accessed ? undefined : "O cliente ainda não acessou o sistema.",
			dealId: trial.dealId,
			dedupeKey: `trial:${trial.id}:${ended ? "ended" : "ending"}`,
		});
	}
}
