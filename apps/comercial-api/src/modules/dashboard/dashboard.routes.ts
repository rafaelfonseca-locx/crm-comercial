import { Router } from "express";
import { env } from "../../config/env.js";
import type { Prisma } from "../../lib/db.js";
import { HttpError, ok } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import {
	endOfLocalDay,
	localMonthKey,
	localMonthRange,
	localMonthStart,
	localYearRange,
	zonedParts,
} from "../../lib/time.js";
import { isManager } from "../../middlewares/auth.js";
import { STAGE_ORDER } from "../deals/stage-rules.js";
import { getStageProbabilities } from "../goals/goals.routes.js";
import {
	averageDaysInStage,
	daysSince,
	isStalled,
	isWithoutContact,
	monthKey,
	stageConversion,
	weightedAmount,
} from "./metrics.js";

/**
 * Painéis prontos por público (M12, Fase 1):
 * - vendedor: minha meta e previsão, tarefas de hoje e atrasadas, negócios sem contato, propostas perto de vencer;
 * - gestor: funil com conversão e tempo por etapa, negócios parados, adiamentos e atividades por executivo;
 * - diretoria: meta x realizado do mês e do ano por linha de serviço, previsão ponderada e motivos de perda.
 */
export const dashboardRouter = Router();

const DAY = 24 * 60 * 60 * 1000;
const dealSummary = {
	id: true,
	stage: true,
	status: true,
	amount: true,
	expectedMonth: true,
	expectedMonthChanges: true,
	stageChangedAt: true,
	lastContactAt: true,
	createdAt: true,
	temperature: true,
	company: { select: { id: true, name: true } },
	service: { select: { id: true, name: true, line: true } },
	owner: { select: { id: true, name: true, color: true } },
} satisfies Prisma.DealSelect;

type DealRow = Prisma.DealGetPayload<{ select: typeof dealSummary }>;
const toPlain = (deal: DealRow) => ({ ...deal, amount: Number(deal.amount) });
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

function requireManagerView(user: Express.Request["user"]) {
	if (!isManager(user)) throw new HttpError(403, "Painel disponível para gestores e diretoria");
}

dashboardRouter.get("/seller", async (req, res) => {
	const userId = req.query.userId && isManager(req.user) ? String(req.query.userId) : req.user.id;
	const now = new Date();
	const tz = env.APP_TIMEZONE;
	const month = localMonthStart(now, tz);
	const range = localMonthRange(month.getUTCFullYear(), month.getUTCMonth() + 1, tz);
	const endOfToday = endOfLocalDay(now, tz);

	const [probabilities, goal, open, wonThisMonth, tasks, proposals] = await Promise.all([
		getStageProbabilities(),
		prisma.goal.aggregate({ where: { month, userId }, _sum: { amount: true } }),
		prisma.deal.findMany({ where: { ownerId: userId, status: "OPEN" }, select: dealSummary }),
		prisma.deal.findMany({
			where: { ownerId: userId, status: "WON", wonAt: { gte: range.start, lt: range.end } },
			select: dealSummary,
		}),
		prisma.activity.findMany({
			where: { assigneeId: userId, completedAt: null, dueAt: { lte: endOfToday } },
			include: {
				deal: { select: { id: true, company: { select: { name: true } }, service: { select: { name: true } } } },
			},
			orderBy: { dueAt: "asc" },
			take: 50,
		}),
		prisma.proposal.findMany({
			where: {
				status: "SENT",
				validUntil: { lte: new Date(now.getTime() + 7 * DAY) },
				deal: { ownerId: userId, status: "OPEN" },
			},
			select: {
				id: true,
				version: true,
				validUntil: true,
				dealId: true,
				deal: { select: { company: { select: { name: true } }, service: { select: { name: true } } } },
			},
			orderBy: { validUntil: "asc" },
		}),
	]);
	const deals = open.map(toPlain);
	const thisMonth = deals.filter((d) => d.expectedMonth && monthKey(d.expectedMonth) === monthKey(month));
	return ok(res, {
		month: monthKey(month),
		goal: Number(goal._sum.amount ?? 0),
		won: sum(wonThisMonth.map((d) => Number(d.amount))),
		wonCount: wonThisMonth.length,
		forecast: sum(thisMonth.map((d) => weightedAmount(d, probabilities))),
		forecastCount: thisMonth.length,
		openAmount: sum(deals.map((d) => d.amount)),
		openCount: deals.length,
		tasks: {
			overdue: tasks.filter((t) => t.dueAt && t.dueAt < now),
			today: tasks.filter((t) => t.dueAt && t.dueAt >= now),
		},
		withoutContact: deals
			.filter((d) => isWithoutContact(d, now))
			.map((d) => ({ ...d, daysWithoutContact: daysSince(d.lastContactAt ?? d.createdAt, now) }))
			.sort((a, b) => (b.daysWithoutContact ?? 0) - (a.daysWithoutContact ?? 0)),
		proposalsExpiring: proposals,
	});
});

dashboardRouter.get("/manager", async (req, res) => {
	requireManagerView(req.user);
	const days = Math.min(Math.max(Number(req.query.days) || 90, 7), 730);
	const ownerId = req.query.ownerId ? String(req.query.ownerId) : undefined;
	const now = new Date();
	const since = new Date(now.getTime() - days * DAY);
	const scope: Prisma.DealWhereInput = ownerId ? { ownerId } : {};

	const [probabilities, open, cohort, activities, users] = await Promise.all([
		getStageProbabilities(),
		prisma.deal.findMany({ where: { ...scope, status: "OPEN" }, select: dealSummary }),
		// Negócios criados no período: base da conversão e do tempo por etapa
		prisma.deal.findMany({
			where: { ...scope, createdAt: { gte: since } },
			select: { id: true, status: true, stageEvents: { select: { dealId: true, toStage: true, createdAt: true } } },
		}),
		prisma.activity.groupBy({
			by: ["authorId", "type"],
			where: {
				createdAt: { gte: since },
				completedAt: { not: null },
				type: { in: ["CALL", "EMAIL", "WHATSAPP", "MEETING", "FOLLOW_UP", "NOTE"] },
				...(ownerId ? { authorId: ownerId } : {}),
			},
			_count: { _all: true },
		}),
		prisma.user.findMany({ where: { active: true }, select: { id: true, name: true, color: true } }),
	]);
	const deals = open.map(toPlain);
	const events = cohort.flatMap((d) => d.stageEvents);
	const overdue = await prisma.activity.groupBy({
		by: ["assigneeId"],
		where: { completedAt: null, dueAt: { lt: now }, deal: { status: "OPEN" } },
		_count: { _all: true },
	});

	return ok(res, {
		days,
		funnel: STAGE_ORDER.map((stage) => {
			const list = deals.filter((d) => d.stage === stage);
			return {
				stage,
				count: list.length,
				amount: sum(list.map((d) => d.amount)),
				weighted: sum(list.map((d) => weightedAmount(d, probabilities))),
				probability: probabilities[stage],
			};
		}),
		conversion: stageConversion(events, new Set(cohort.filter((d) => d.status === "WON").map((d) => d.id))),
		avgDaysInStage: averageDaysInStage(events),
		cohort: {
			created: cohort.length,
			won: cohort.filter((d) => d.status === "WON").length,
			declined: cohort.filter((d) => d.status === "DECLINED").length,
		},
		stalled: deals
			.filter((d) => isStalled(d, now))
			.map((d) => ({ ...d, daysInStage: daysSince(d.stageChangedAt, now) }))
			.sort((a, b) => (b.daysInStage ?? 0) - (a.daysInStage ?? 0))
			.slice(0, 50),
		postponed: deals
			.filter((d) => d.expectedMonthChanges >= 2)
			.sort((a, b) => b.expectedMonthChanges - a.expectedMonthChanges),
		activitiesByUser: users
			.map((user) => {
				const rows = activities.filter((a) => a.authorId === user.id);
				const count = (type: string) => rows.find((r) => r.type === type)?._count._all ?? 0;
				return {
					user,
					calls: count("CALL") + count("WHATSAPP") + count("EMAIL"),
					meetings: count("MEETING"),
					followUps: count("FOLLOW_UP"),
					notes: count("NOTE"),
					total: sum(rows.map((r) => r._count._all)),
					overdue: overdue.find((o) => o.assigneeId === user.id)?._count._all ?? 0,
					openDeals: deals.filter((d) => d.owner?.id === user.id).length,
				};
			})
			.filter((row) => row.total > 0 || row.openDeals > 0 || row.overdue > 0)
			.sort((a, b) => b.total - a.total),
	});
});

dashboardRouter.get("/director", async (req, res) => {
	requireManagerView(req.user);
	const now = new Date();
	const tz = env.APP_TIMEZONE;
	const thisYear = zonedParts(now, tz).year;
	const year = Number(req.query.year) || thisYear;
	// Metas usam datas "só data" (UTC); ganhos e declínios são instantes, contados no fuso local
	const yearStart = new Date(Date.UTC(year, 0, 1));
	const yearEnd = new Date(Date.UTC(year + 1, 0, 1));
	const localYear = localYearRange(year, tz);
	const currentMonth = year === thisYear ? localMonthKey(now, tz) : `${year}-12`;

	const [probabilities, goals, won, open, declined, services] = await Promise.all([
		getStageProbabilities(),
		prisma.goal.findMany({ where: { month: { gte: yearStart, lt: yearEnd }, userId: "" } }),
		prisma.deal.findMany({
			where: { status: "WON", wonAt: { gte: localYear.start, lt: localYear.end } },
			select: { ...dealSummary, wonAt: true },
		}),
		prisma.deal.findMany({ where: { status: "OPEN" }, select: dealSummary }),
		prisma.deal.groupBy({
			by: ["declineReason"],
			where: { status: "DECLINED", closedAt: { gte: localYear.start, lt: localYear.end } },
			_count: { _all: true },
			_sum: { amount: true },
		}),
		prisma.service.findMany({ select: { line: true } }),
	]);
	const wonDeals = won.map((d) => ({ ...toPlain(d), wonAt: d.wonAt }));
	const openDeals = open.map(toPlain);
	const lines = [...new Set([...services.map((s) => s.line), ...goals.map((g) => g.line).filter(Boolean)])];
	const goalFor = (line: string | null, month?: string) =>
		sum(
			goals
				.filter((g) => (line === null ? true : g.line === line) && (!month || monthKey(g.month) === month))
				.map((g) => Number(g.amount)),
		);
	// A meta total do mês é a meta sem linha; se não houver, soma as linhas
	const totalGoal = (month?: string) => {
		const overall = sum(
			goals.filter((g) => g.line === "" && (!month || monthKey(g.month) === month)).map((g) => Number(g.amount)),
		);
		return overall || goalFor(null, month);
	};
	const months = Array.from({ length: 12 }, (_, i) => monthKey(new Date(Date.UTC(year, i, 1))));

	return ok(res, {
		year,
		month: currentMonth,
		months: months.map((m) => ({
			month: m,
			goal: totalGoal(m),
			won: sum(wonDeals.filter((d) => d.wonAt && localMonthKey(d.wonAt, tz) === m).map((d) => d.amount)),
			forecast: sum(
				openDeals
					.filter((d) => d.expectedMonth && monthKey(d.expectedMonth) === m)
					.map((d) => weightedAmount(d, probabilities)),
			),
		})),
		byLine: lines
			.map((line) => {
				const lineWon = wonDeals.filter((d) => d.service.line === line);
				const lineOpen = openDeals.filter((d) => d.service.line === line);
				return {
					line,
					goalMonth: goalFor(line, currentMonth),
					wonMonth: sum(
						lineWon.filter((d) => d.wonAt && localMonthKey(d.wonAt, tz) === currentMonth).map((d) => d.amount),
					),
					goalYear: goalFor(line),
					wonYear: sum(lineWon.map((d) => d.amount)),
					forecastMonth: sum(
						lineOpen
							.filter((d) => d.expectedMonth && monthKey(d.expectedMonth) === currentMonth)
							.map((d) => weightedAmount(d, probabilities)),
					),
					pipeline: sum(lineOpen.map((d) => d.amount)),
				};
			})
			.sort((a, b) => b.wonYear + b.pipeline - (a.wonYear + a.pipeline)),
		totals: {
			goalYear: totalGoal(),
			wonYear: sum(wonDeals.map((d) => d.amount)),
			goalMonth: totalGoal(currentMonth),
			wonMonth: sum(
				wonDeals.filter((d) => d.wonAt && localMonthKey(d.wonAt, tz) === currentMonth).map((d) => d.amount),
			),
			pipeline: sum(openDeals.map((d) => d.amount)),
			weightedPipeline: sum(openDeals.map((d) => weightedAmount(d, probabilities))),
		},
		ranking: Object.values(
			wonDeals.reduce<Record<string, { user: DealRow["owner"]; amount: number; count: number }>>((acc, d) => {
				const key = d.owner?.id ?? "none";
				acc[key] ??= { user: d.owner, amount: 0, count: 0 };
				acc[key].amount += d.amount;
				acc[key].count++;
				return acc;
			}, {}),
		).sort((a, b) => b.amount - a.amount),
		declineReasons: declined
			.map((r) => ({ reason: r.declineReason, count: r._count._all, amount: Number(r._sum.amount ?? 0) }))
			.sort((a, b) => b.count - a.count),
	});
});
