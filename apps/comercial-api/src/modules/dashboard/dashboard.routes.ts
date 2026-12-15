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
	localWeekKey,
	localYearRange,
	startOfLocalDay,
	zonedParts,
} from "../../lib/time.js";
import { isManager } from "../../middlewares/auth.js";
import { STAGE_ORDER } from "../deals/stage-rules.js";
import { getStageProbabilityInfo } from "../goals/goals.routes.js";
import { objectionRanking } from "../playbook/playbook.routes.js";
import { campaignAttribution } from "./attribution.js";
import { leadChannel } from "./channels.js";
import { clientInsights } from "./clients.js";
import { cycleInsights } from "./cycle.js";
import {
	STALLED_DAYS,
	averageDaysInStage,
	daysSince,
	isStalled,
	isWithoutContact,
	meetingStats,
	monthKey,
	stageConversion,
	weightedAmount,
} from "./metrics.js";
import { requestedMonth, resolvePeriod } from "./period.js";
import { portfolioDecisions } from "./portfolio-decision.js";
import { serviceInsights } from "./services.js";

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

type PlainDeal = ReturnType<typeof toPlain>;
type ProbabilityInfo = Awaited<ReturnType<typeof getStageProbabilityInfo>>;

/** Resumo de como a previsão ponderada foi calculada, para o painel avisar quando os números são genéricos. */
const probabilitySummary = (info: ProbabilityInfo) => ({
	mode: info.mode,
	usesDefaults: info.usesDefaults,
	values: info.values,
	origin: info.origin,
});

/** Dinheiro em andamento por etapa: total, ponderado e quanto está parado além do prazo da etapa. */
function moneyByStage(deals: PlainDeal[], probabilities: Record<string, number>, now: Date) {
	return STAGE_ORDER.map((stage) => {
		const list = deals.filter((d) => d.stage === stage);
		const stalled = list.filter((d) => isStalled(d, now));
		return {
			stage,
			count: list.length,
			amount: sum(list.map((d) => d.amount)),
			weighted: sum(list.map((d) => weightedAmount(d, probabilities as never))),
			probability: probabilities[stage],
			stalledCount: stalled.length,
			stalledAmount: sum(stalled.map((d) => d.amount)),
		};
	});
}

/** Filtro de serviço do painel (vale para todos os gráficos da página). */
const serviceOf = (req: { query: Record<string, unknown> }) => Number(req.query.serviceId) || undefined;

/** Reuniões com data no intervalo (registro sem data conta pela criação). */
function loadMeetings(start: Date, end: Date, assigneeId?: string, serviceId?: number) {
	return prisma.activity.findMany({
		where: {
			type: "MEETING",
			...(assigneeId ? { assigneeId } : {}),
			...(serviceId ? { deal: { serviceId } } : {}),
			OR: [{ dueAt: { gte: start, lt: end } }, { dueAt: null, createdAt: { gte: start, lt: end } }],
		},
		select: {
			assigneeId: true,
			authorId: true,
			dueAt: true,
			createdAt: true,
			completedAt: true,
			meetingChannel: true,
			meetingKind: true,
			rescheduledCount: true,
			noShow: true,
		},
	});
}

/** Mesmo instante um ano antes (comparação com o ano anterior). */
const lastYear = (date: Date) => {
	const d = new Date(date);
	d.setUTCFullYear(d.getUTCFullYear() - 1);
	return d;
};

function requireManagerView(user: Express.Request["user"]) {
	if (!isManager(user)) throw new HttpError(403, "Painel disponível para gestores e diretoria");
}

dashboardRouter.get("/seller", async (req, res) => {
	const userId = req.query.userId && isManager(req.user) ? String(req.query.userId) : req.user.id;
	const serviceId = serviceOf(req);
	const now = new Date();
	const tz = env.APP_TIMEZONE;
	const [monthYear, monthNumber] = requestedMonth(req.query.month, now, tz).split("-").map(Number);
	const month = new Date(Date.UTC(monthYear, monthNumber - 1, 1));
	const range = localMonthRange(monthYear, monthNumber, tz);
	const endOfToday = endOfLocalDay(now, tz);

	const [probabilityInfo, goal, open, wonThisMonth, wonLastYear, meetings, tasks, proposals] = await Promise.all([
		getStageProbabilityInfo(),
		prisma.goal.aggregate({ where: { month, userId, serviceId: serviceId ?? 0 }, _sum: { amount: true, count: true } }),
		prisma.deal.findMany({ where: { ownerId: userId, serviceId, status: "OPEN" }, select: dealSummary }),
		prisma.deal.findMany({
			where: { ownerId: userId, serviceId, status: "WON", wonAt: { gte: range.start, lt: range.end } },
			select: dealSummary,
		}),
		// Mesmo mês do ano anterior, até o mesmo dia
		prisma.deal.aggregate({
			where: {
				ownerId: userId,
				serviceId,
				status: "WON",
				wonAt: { gte: lastYear(range.start), lt: lastYear(now < range.end ? now : range.end) },
			},
			_sum: { amount: true },
			_count: { _all: true },
		}),
		loadMeetings(range.start, range.end, userId, serviceId),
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
	const probabilities = probabilityInfo.values;
	const deals = open.map(toPlain);
	const thisMonth = deals.filter((d) => d.expectedMonth && monthKey(d.expectedMonth) === monthKey(month));
	// Meu dia: reuniões de hoje e negócios sem nenhum próximo passo agendado
	const [meetingsToday, withNextStep] = await Promise.all([
		prisma.activity.findMany({
			where: {
				type: "MEETING",
				assigneeId: userId,
				dueAt: { gte: startOfLocalDay(now, tz), lte: endOfToday },
			},
			select: {
				id: true,
				title: true,
				dueAt: true,
				completedAt: true,
				noShow: true,
				meetingUrl: true,
				meetingChannel: true,
				deal: { select: { id: true, company: { select: { name: true } }, service: { select: { name: true } } } },
			},
			orderBy: { dueAt: "asc" },
		}),
		prisma.activity.groupBy({
			by: ["dealId"],
			where: { completedAt: null, dueAt: { gte: now }, deal: { ownerId: userId, status: "OPEN" } },
		}),
	]);
	const hasNext = new Set(withNextStep.map((a) => a.dealId));
	return ok(res, {
		meetingsToday,
		noNextStep: deals
			.filter((d) => !hasNext.has(d.id))
			.sort((a, b) => b.amount - a.amount)
			.slice(0, 50),
		stalled: deals
			.filter((d) => isStalled(d, now))
			.map((d) => ({ ...d, daysInStage: daysSince(d.stageChangedAt, now), stalledLimit: STALLED_DAYS[d.stage] }))
			.sort((a, b) => (b.daysInStage ?? 0) - (a.daysInStage ?? 0))
			.slice(0, 50),
		month: monthKey(month),
		goal: Number(goal._sum.amount ?? 0),
		goalCount: goal._sum.count ?? 0,
		won: sum(wonThisMonth.map((d) => Number(d.amount))),
		wonCount: wonThisMonth.length,
		lastYear: { won: Number(wonLastYear._sum.amount ?? 0), wonCount: wonLastYear._count._all },
		meetings: meetingStats(meetings, now),
		byStage: moneyByStage(deals, probabilities, now),
		probabilities: probabilitySummary(probabilityInfo),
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
	const ownerId = req.query.ownerId ? String(req.query.ownerId) : undefined;
	const serviceId = serviceOf(req);
	const now = new Date();
	const period = resolvePeriod(req.query.period ?? req.query.days, now, env.APP_TIMEZONE);
	const { start: since, end: until, days } = period;
	const scope: Prisma.DealWhereInput = { ...(ownerId ? { ownerId } : {}), ...(serviceId ? { serviceId } : {}) };

	const [probabilityInfo, open, cohort, activities, users] = await Promise.all([
		getStageProbabilityInfo(),
		prisma.deal.findMany({ where: { ...scope, status: "OPEN" }, select: dealSummary }),
		// Negócios criados no período: base da conversão e do tempo por etapa
		prisma.deal.findMany({
			where: { ...scope, createdAt: { gte: since, lt: until } },
			select: {
				id: true,
				status: true,
				amount: true,
				stageEvents: { select: { dealId: true, toStage: true, createdAt: true } },
			},
		}),
		prisma.activity.groupBy({
			by: ["authorId", "type"],
			where: {
				createdAt: { gte: since, lt: until },
				completedAt: { not: null },
				type: { in: ["CALL", "EMAIL", "WHATSAPP", "MEETING", "FOLLOW_UP", "NOTE"] },
				...(ownerId ? { authorId: ownerId } : {}),
				...(serviceId ? { deal: { serviceId } } : {}),
			},
			_count: { _all: true },
		}),
		prisma.user.findMany({ where: { active: true }, select: { id: true, name: true, color: true } }),
	]);
	const probabilities = probabilityInfo.values;
	const deals = open.map(toPlain);
	const events = cohort.flatMap((d) => d.stageEvents);
	const [meetings, meetingsPrev, previous, sources, signature] = await Promise.all([
		loadMeetings(since, until, ownerId, serviceId),
		loadMeetings(lastYear(since), lastYear(until), ownerId, serviceId),
		// Mesmo período do ano anterior
		prisma.deal.findMany({
			where: { ...scope, createdAt: { gte: lastYear(since), lt: lastYear(until) } },
			select: { status: true, amount: true },
		}),
		prisma.deal.groupBy({
			by: ["source", "status"],
			where: { ...scope, createdAt: { gte: since, lt: until } },
			_count: { _all: true },
			_sum: { amount: true },
		}),
		prisma.contract.findMany({
			where: {
				stage: { in: ["AWAITING_CLIENT", "AWAITING_LOCX", "CLAUSE_REVIEW", "INITIAL_REVIEW"] },
				...(ownerId ? { ownerId } : {}),
				...(serviceId ? { deal: { serviceId } } : {}),
			},
			select: {
				id: true,
				stage: true,
				stageChangedAt: true,
				company: { select: { name: true } },
				owner: { select: { id: true, name: true, color: true } },
			},
			orderBy: { stageChangedAt: "asc" },
		}),
	]);
	const touched = await prisma.deal.findMany({
		where: { ...scope, createdAt: { gte: since, lt: until } },
		select: {
			status: true,
			amount: true,
			touches: { select: { source: true, medium: true, campaign: true }, orderBy: { createdAt: "asc" } },
		},
	});
	const proposalsSent = await prisma.proposal.findMany({
		where: {
			sentAt: { gte: since, lt: until },
			deal: { ...(ownerId ? { ownerId } : {}), ...(serviceId ? { serviceId } : {}) },
		},
		select: { status: true, deal: { select: { ownerId: true } } },
	});
	const sourceNames = [...new Set(sources.map((r) => r.source ?? "Não informado"))];
	const overdue = await prisma.activity.groupBy({
		by: ["assigneeId"],
		where: { completedAt: null, dueAt: { lt: now }, deal: { status: "OPEN", serviceId } },
		_count: { _all: true },
	});

	const cohortSummary = (list: { status: string; amount: unknown }[]) => {
		const of = (status?: string) => list.filter((d) => !status || d.status === status);
		const total = (l: { amount: unknown }[]) => sum(l.map((d) => Number(d.amount)));
		return {
			created: list.length,
			createdAmount: total(list),
			won: of("WON").length,
			wonAmount: total(of("WON")),
			declined: of("DECLINED").length,
			declinedAmount: total(of("DECLINED")),
		};
	};

	return ok(res, {
		days,
		period: { key: period.key, start: since, end: until },
		probabilities: probabilitySummary(probabilityInfo),
		funnel: moneyByStage(deals, probabilities, now),
		meetings: meetingStats(meetings, now),
		meetingsPrev: meetingStats(meetingsPrev, lastYear(until)),
		proposalsSent: proposalsSent.length,
		conversion: stageConversion(events, new Set(cohort.filter((d) => d.status === "WON").map((d) => d.id))),
		avgDaysInStage: averageDaysInStage(events),
		cohort: cohortSummary(cohort),
		cohortPrev: cohortSummary(previous),
		stalled: deals
			.filter((d) => isStalled(d, now))
			.map((d) => ({ ...d, daysInStage: daysSince(d.stageChangedAt, now), stalledLimit: STALLED_DAYS[d.stage] }))
			.sort((a, b) => b.amount - a.amount || (b.daysInStage ?? 0) - (a.daysInStage ?? 0))
			.slice(0, 50),
		postponed: deals
			.filter((d) => d.expectedMonthChanges >= 2)
			.sort((a, b) => b.expectedMonthChanges - a.expectedMonthChanges),
		meetingsByUser: users
			.map((user) => {
				const rows = meetings.filter((m) => (m.assigneeId ?? m.authorId) === user.id);
				const count = (filter: (m: (typeof rows)[number]) => boolean) => rows.filter(filter).length;
				return {
					user,
					total: count(() => true),
					held: count((m) => !!m.completedAt && !m.noShow),
					noShow: count((m) => m.noShow),
					notHeld: count((m) => !m.completedAt && (m.dueAt ?? m.createdAt) < now),
					online: count((m) => m.meetingChannel === "ONLINE"),
					inPerson: count((m) => m.meetingChannel === "IN_PERSON"),
					byKind: Object.fromEntries(
						["PRESENTATION", "ALIGNMENT", "NEGOTIATION", "KICKOFF", "FOLLOW_UP", "OTHER"].map((k) => [
							k,
							count((m) => m.meetingKind === k),
						]),
					),
				};
			})
			.filter((r) => r.total > 0)
			.sort((a, b) => b.total - a.total),
		objections: await objectionRanking(since, ownerId),
		bySource: sourceNames
			.map((source) => {
				const rows = sources.filter((r) => (r.source ?? "Não informado") === source);
				const of = (status: string) => rows.find((r) => r.status === status);
				const won = of("WON")?._count._all ?? 0;
				const declined = of("DECLINED")?._count._all ?? 0;
				return {
					source,
					created: sum(rows.map((r) => r._count._all)),
					won,
					declined,
					wonAmount: Number(of("WON")?._sum.amount ?? 0),
					rate: won + declined ? won / (won + declined) : null,
				};
			})
			.sort((a, b) => b.created - a.created),
		byCampaign: campaignAttribution(touched).slice(0, 15),
		contractsPending: signature.map((c) => ({ ...c, daysInStage: daysSince(c.stageChangedAt, now) ?? 0 })),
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
					proposalsSent: proposalsSent.filter((p) => p.deal.ownerId === user.id).length,
					proposalsAccepted: proposalsSent.filter((p) => p.deal.ownerId === user.id && p.status === "ACCEPTED").length,
					overdue: overdue.find((o) => o.assigneeId === user.id)?._count._all ?? 0,
					openDeals: deals.filter((d) => d.owner?.id === user.id).length,
				};
			})
			.filter((row) => row.total > 0 || row.openDeals > 0 || row.overdue > 0 || row.proposalsSent > 0)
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
	const askedMonth =
		typeof req.query.month === "string" && req.query.month.startsWith(`${year}-`) ? req.query.month : null;
	const currentMonth = askedMonth ?? (year === thisYear ? localMonthKey(now, tz) : `${year}-12`);

	const prevYear = localYearRange(year - 1, tz);
	const serviceId = serviceOf(req);
	// Comparação justa no ano corrente: ano anterior até o mesmo dia
	const prevUntil = year === thisYear ? lastYear(now) : prevYear.end;
	const yearUntil = year === thisYear ? now : localYear.end;
	const [probabilityInfo, goals, won, wonPrev, open, declined, services, meetings, meetingsPrev, created, createdPrev] =
		await Promise.all([
			getStageProbabilityInfo(),
			prisma.goal.findMany({
				where: { month: { gte: yearStart, lt: yearEnd }, userId: "", serviceId: serviceId ?? 0 },
			}),
			prisma.deal.findMany({
				where: { serviceId, status: "WON", wonAt: { gte: localYear.start, lt: localYear.end } },
				select: { ...dealSummary, wonAt: true },
			}),
			prisma.deal.findMany({
				where: { serviceId, status: "WON", wonAt: { gte: prevYear.start, lt: prevYear.end } },
				select: { amount: true, wonAt: true },
			}),
			prisma.deal.findMany({ where: { serviceId, status: "OPEN" }, select: dealSummary }),
			prisma.deal.groupBy({
				by: ["declineReason"],
				where: { serviceId, status: "DECLINED", closedAt: { gte: localYear.start, lt: localYear.end } },
				_count: { _all: true },
				_sum: { amount: true },
			}),
			prisma.service.findMany({ select: { line: true } }),
			loadMeetings(localYear.start, yearUntil, undefined, serviceId),
			loadMeetings(prevYear.start, prevUntil, undefined, serviceId),
			prisma.deal.count({ where: { serviceId, createdAt: { gte: localYear.start, lt: yearUntil } } }),
			prisma.deal.count({ where: { serviceId, createdAt: { gte: prevYear.start, lt: prevUntil } } }),
		]);
	const probabilities = probabilityInfo.values;
	const prevDeals = wonPrev.map((d) => ({ amount: Number(d.amount), wonAt: d.wonAt as Date }));
	const prevYtd = prevDeals.filter((d) => d.wonAt < prevUntil);
	const prevMonthKey = (m: string) => `${Number(m.slice(0, 4)) - 1}${m.slice(4)}`;
	const wonDeals = won.map((d) => ({ ...toPlain(d), wonAt: d.wonAt }));
	const openDeals = open.map(toPlain);
	const lines = [...new Set([...services.map((s) => s.line), ...goals.map((g) => g.line).filter(Boolean)])];
	type GoalField = "amount" | "count";
	const value = (g: (typeof goals)[number], field: GoalField) =>
		field === "amount" ? Number(g.amount) : (g.count ?? 0);
	const goalFor = (line: string | null, month?: string, field: GoalField = "amount") =>
		sum(
			goals
				.filter((g) => (line === null ? true : g.line === line) && (!month || monthKey(g.month) === month))
				.map((g) => value(g, field)),
		);
	// A meta total do mês é a meta sem linha; se não houver, soma as linhas
	const totalGoal = (month?: string, field: GoalField = "amount") => {
		const overall = sum(
			goals.filter((g) => g.line === "" && (!month || monthKey(g.month) === month)).map((g) => value(g, field)),
		);
		return overall || goalFor(null, month, field);
	};
	const wonIn = (m: string) => wonDeals.filter((d) => d.wonAt && localMonthKey(d.wonAt, tz) === m);
	const prevIn = (m: string) => prevDeals.filter((d) => localMonthKey(d.wonAt, tz) === prevMonthKey(m));
	const months = Array.from({ length: 12 }, (_, i) => monthKey(new Date(Date.UTC(year, i, 1))));

	return ok(res, {
		year,
		month: currentMonth,
		probabilities: probabilitySummary(probabilityInfo),
		byStage: moneyByStage(openDeals, probabilities, now),
		meetings: meetingStats(meetings, now),
		meetingsPrev: meetingStats(meetingsPrev, prevUntil),
		months: months.map((m) => ({
			month: m,
			goal: totalGoal(m),
			goalCount: totalGoal(m, "count"),
			won: sum(wonIn(m).map((d) => d.amount)),
			wonCount: wonIn(m).length,
			wonPrev: sum(prevIn(m).map((d) => d.amount)),
			wonCountPrev: prevIn(m).length,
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
					goalCountYear: goalFor(line, undefined, "count"),
					wonCountYear: lineWon.length,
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
			wonMonth: sum(wonIn(currentMonth).map((d) => d.amount)),
			goalCountYear: totalGoal(undefined, "count"),
			wonCountYear: wonDeals.length,
			goalCountMonth: totalGoal(currentMonth, "count"),
			wonCountMonth: wonIn(currentMonth).length,
			// Ano anterior até o mesmo dia (ou o ano inteiro, se o ano escolhido já terminou)
			wonPrevYtd: sum(prevYtd.map((d) => d.amount)),
			wonCountPrevYtd: prevYtd.length,
			wonPrevYear: sum(prevDeals.map((d) => d.amount)),
			wonPrevMonth: sum(
				prevIn(currentMonth)
					.filter((d) => d.wonAt < prevUntil)
					.map((d) => d.amount),
			),
			createdYtd: created,
			createdPrevYtd: createdPrev,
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

/**
 * Cascata do pipeline no mês (T38): começou com, entrou, ganhou, perdeu, adiou para depois e terminou com.
 * Valores atuais dos negócios (o valor no início do mês não é guardado).
 */
dashboardRouter.get("/cascade", async (req, res) => {
	requireManagerView(req.user);
	const tz = env.APP_TIMEZONE;
	const now = new Date();
	const [y, m] = String(req.query.month ?? localMonthKey(now, tz))
		.split("-")
		.map(Number);
	const { start, end } = localMonthRange(y, m, tz);
	const monthDate = new Date(Date.UTC(y, m - 1, 1));
	const ownerId = req.query.ownerId ? String(req.query.ownerId) : undefined;
	const serviceId = serviceOf(req);
	const scope: Prisma.DealWhereInput = { ...(ownerId ? { ownerId } : {}), ...(serviceId ? { serviceId } : {}) };
	const select = { id: true, amount: true } as const;
	const [atStart, entered, won, lost, changes, expected] = await Promise.all([
		prisma.deal.findMany({
			where: { ...scope, createdAt: { lt: start }, OR: [{ closedAt: null }, { closedAt: { gte: start } }] },
			select,
		}),
		prisma.deal.findMany({ where: { ...scope, createdAt: { gte: start, lt: end } }, select }),
		prisma.deal.findMany({ where: { ...scope, status: "WON", wonAt: { gte: start, lt: end } }, select }),
		prisma.deal.findMany({ where: { ...scope, status: "DECLINED", closedAt: { gte: start, lt: end } }, select }),
		prisma.dealForecastChange.findMany({
			where: { createdAt: { gte: start, lt: end }, fromMonth: monthDate, deal: scope },
			select: { dealId: true, toMonth: true, deal: { select } },
		}),
		prisma.deal.findMany({
			where: { ...scope, OR: [{ expectedMonth: monthDate }, { forecastChanges: { some: { fromMonth: monthDate } } }] },
			select,
		}),
	]);
	const total = (list: { amount: unknown }[]) => sum(list.map((d) => Number(d.amount)));
	const postponedDeals = [
		...new Map(changes.filter((c) => !c.toMonth || c.toMonth > monthDate).map((c) => [c.dealId, c.deal])).values(),
	];
	const steps = {
		start: { count: atStart.length, amount: total(atStart) },
		entered: { count: entered.length, amount: total(entered) },
		won: { count: won.length, amount: total(won) },
		lost: { count: lost.length, amount: total(lost) },
		postponed: { count: postponedDeals.length, amount: total(postponedDeals) },
	};
	return ok(res, {
		month: `${y}-${String(m).padStart(2, "0")}`,
		...steps,
		end: {
			count: steps.start.count + steps.entered.count - steps.won.count - steps.lost.count,
			amount: steps.start.amount + steps.entered.amount - steps.won.amount - steps.lost.amount,
		},
		// Dos negócios previstos para o mês, quantos foram empurrados para depois
		postponementRate: expected.length ? postponedDeals.length / expected.length : null,
		expectedInMonth: expected.length,
	});
});

/**
 * Chegadas de negócios por canal ao longo do tempo (semana ou mês), com o total do mesmo período do ano anterior.
 * O canal junta origem, UTMs/RD/WhatsApp e as ferramentas do CRM (ver `leadChannel`).
 */
dashboardRouter.get("/arrivals", async (req, res) => {
	const tz = env.APP_TIMEZONE;
	const period = resolvePeriod(req.query.period ?? req.query.days, new Date(), tz);
	const days = period.days;
	const group = req.query.group === "month" || days > 120 ? "month" : "week";
	// Vendedor vê só os seus; gestor escolhe o executivo ou vê todos
	const ownerId = isManager(req.user) ? (req.query.ownerId ? String(req.query.ownerId) : undefined) : req.user.id;
	const { start: since, end: now } = period;
	const serviceId = serviceOf(req);
	const scope: Prisma.DealWhereInput = { ...(ownerId ? { ownerId } : {}), ...(serviceId ? { serviceId } : {}) };
	const select = {
		createdAt: true,
		source: true,
		eventId: true,
		partnerId: true,
		status: true,
		amount: true,
		touches: { select: { source: true, medium: true }, orderBy: { createdAt: "asc" }, take: 1 },
	} satisfies Prisma.DealSelect;
	const [deals, previous] = await Promise.all([
		prisma.deal.findMany({ where: { ...scope, createdAt: { gte: since, lt: now } }, select }),
		prisma.deal.findMany({ where: { ...scope, createdAt: { gte: lastYear(since), lt: lastYear(now) } }, select }),
	]);
	const bucket = (date: Date) => (group === "month" ? localMonthKey(date, tz) : localWeekKey(date, tz));
	const channelOf = (d: (typeof deals)[number]) => leadChannel({ ...d, touch: d.touches[0] ?? null });
	const periods: string[] = [];
	for (let t = since.getTime(); t <= now.getTime(); t += DAY) {
		const key = bucket(new Date(t));
		if (!periods.includes(key)) periods.push(key);
	}
	const rows = deals.map((d) => ({ period: bucket(d.createdAt), channel: channelOf(d), deal: d }));
	const channels = [...new Set(rows.map((r) => r.channel))]
		.map((channel) => {
			const list = rows.filter((r) => r.channel === channel);
			const won = list.filter((r) => r.deal.status === "WON");
			return {
				channel,
				count: list.length,
				amount: sum(list.map((r) => Number(r.deal.amount))),
				won: won.length,
				wonAmount: sum(won.map((r) => Number(r.deal.amount))),
				previous: previous.filter((d) => channelOf(d) === channel).length,
			};
		})
		.sort((a, b) => b.count - a.count);
	return ok(res, {
		days,
		period: period.key,
		group,
		periods: periods.map((period) => ({
			period,
			total: rows.filter((r) => r.period === period).length,
			byChannel: Object.fromEntries(
				channels.map((c) => [c.channel, rows.filter((r) => r.period === period && r.channel === c.channel).length]),
			),
		})),
		channels,
		total: deals.length,
		previousTotal: previous.length,
	});
});

/** Visão de clientes: serviços contratados, segmentos e qual serviço domina em cada mercado. */
dashboardRouter.get("/clients", async (req, res) => {
	const serviceId = serviceOf(req);
	const [deals, health] = await Promise.all([
		prisma.deal.findMany({
			where: { serviceId },
			select: {
				companyId: true,
				status: true,
				amount: true,
				company: { select: { segment: true, customerSince: true } },
				service: { select: { name: true } },
			},
		}),
		prisma.company.groupBy({
			by: ["health"],
			where: { customerSince: { not: null }, ...(serviceId ? { deals: { some: { serviceId, status: "WON" } } } : {}) },
			_count: { _all: true },
		}),
	]);
	return ok(res, {
		...clientInsights(
			deals.map((d) => ({
				companyId: d.companyId,
				segment: d.company.segment,
				service: d.service.name,
				status: d.status,
				amount: Number(d.amount),
				isClient: !!d.company.customerSince,
			})),
		),
		byHealth: health.map((h) => ({ health: h.health, count: h._count._all })),
	});
});

/** Gestão por serviço no ano escolhido (ano corrente até hoje), com o mesmo período do ano anterior. */
dashboardRouter.get("/services", async (req, res) => {
	const tz = env.APP_TIMEZONE;
	const now = new Date();
	const thisYear = zonedParts(now, tz).year;
	const year = Number(req.query.year) || thisYear;
	const range = localYearRange(year, tz);
	const prev = localYearRange(year - 1, tz);
	const end = year === thisYear ? now : range.end;
	const prevEnd = year === thisYear ? lastYear(now) : prev.end;
	const ownerId = isManager(req.user) ? (req.query.ownerId ? String(req.query.ownerId) : undefined) : undefined;
	const [probabilities, deals] = await Promise.all([
		getStageProbabilityInfo(),
		prisma.deal.findMany({
			where: {
				...(ownerId ? { ownerId } : {}),
				serviceId: serviceOf(req),
				OR: [
					{ status: { in: ["OPEN", "STAND_BY"] } },
					{ createdAt: { gte: prev.start } },
					{ closedAt: { gte: prev.start } },
				],
			},
			select: {
				serviceId: true,
				status: true,
				stage: true,
				amount: true,
				createdAt: true,
				wonAt: true,
				closedAt: true,
				declineReason: true,
				service: { select: { name: true, line: true } },
			},
		}),
	]);
	const months = Array.from({ length: 12 }, (_, i) => monthKey(new Date(Date.UTC(year, i, 1))));
	const margins = new Map(
		(await prisma.service.findMany({ select: { id: true, marginPercent: true } })).map((m) => [
			m.id,
			m.marginPercent === null ? null : Number(m.marginPercent),
		]),
	);
	const services = serviceInsights(
		deals.map((d) => {
			const amount = Number(d.amount);
			return {
				serviceId: d.serviceId,
				service: d.service.name,
				line: d.service.line,
				status: d.status,
				amount,
				weighted: d.status === "OPEN" ? weightedAmount({ amount, stage: d.stage }, probabilities.values) : 0,
				createdAt: d.createdAt,
				wonAt: d.wonAt,
				closedAt: d.closedAt,
				declineReason: d.declineReason,
			};
		}),
		{ start: range.start, end },
		{ start: prev.start, end: prevEnd },
		(date) => localMonthKey(date, tz),
		months,
	);
	const decisions = portfolioDecisions(
		services.map((sv) => ({ ...sv, marginPercent: margins.get(sv.serviceId) ?? null })),
	);
	return ok(res, {
		year,
		probabilities: probabilitySummary(probabilities),
		services: services.map((sv) => ({
			...sv,
			marginPercent: margins.get(sv.serviceId) ?? null,
			...(decisions.get(sv.serviceId) ?? { decision: "KEEP", reason: "", growth: null }),
		})),
	});
});

/** Lead time do ciclo de venda: negócios criados ou encerrados no período, por etapa, serviço e executivo. */
dashboardRouter.get("/cycle", async (req, res) => {
	const period = resolvePeriod(req.query.period ?? req.query.days ?? "365", new Date(), env.APP_TIMEZONE);
	const days = period.days;
	const ownerId = isManager(req.user) ? (req.query.ownerId ? String(req.query.ownerId) : undefined) : undefined;
	const { start: since, end: until } = period;
	const deals = await prisma.deal.findMany({
		where: {
			...(ownerId ? { ownerId } : {}),
			serviceId: serviceOf(req),
			OR: [{ createdAt: { gte: since, lt: until } }, { closedAt: { gte: since, lt: until } }],
		},
		select: {
			status: true,
			createdAt: true,
			wonAt: true,
			closedAt: true,
			service: { select: { name: true } },
			owner: { select: { name: true } },
			company: { select: { segment: true } },
			stageEvents: { select: { toStage: true, createdAt: true } },
		},
	});
	return ok(res, {
		days,
		...cycleInsights(
			deals.map((d) => ({
				status: d.status,
				createdAt: d.createdAt,
				wonAt: d.wonAt,
				closedAt: d.closedAt,
				service: d.service.name,
				owner: d.owner?.name ?? "Sem responsável",
				segment: d.company.segment,
				events: d.stageEvents,
			})),
		),
	});
});

/**
 * Meta x realizado mês a mês em vários anos (para comparar com anos anteriores), no total ou de um serviço.
 * Sem serviço: meta total da empresa (ou a soma das linhas). Com serviço: a meta cadastrada para o serviço.
 */
dashboardRouter.get("/goal-history", async (req, res) => {
	const tz = env.APP_TIMEZONE;
	const thisYear = zonedParts(new Date(), tz).year;
	const years = [
		...new Set(
			String(req.query.years ?? `${thisYear - 1},${thisYear}`)
				.split(",")
				.map(Number)
				.filter((y) => y >= 2000 && y <= thisYear + 1),
		),
	]
		.sort()
		.slice(-6);
	const serviceId = Number(req.query.serviceId) || 0;
	const ownerId = isManager(req.user) ? (req.query.ownerId ? String(req.query.ownerId) : undefined) : undefined;
	const rows = await Promise.all(
		years.map(async (year) => {
			const range = localYearRange(year, tz);
			const [goals, won] = await Promise.all([
				prisma.goal.findMany({
					where: {
						month: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) },
						userId: ownerId ?? "",
						serviceId,
					},
				}),
				prisma.deal.findMany({
					where: {
						status: "WON",
						wonAt: { gte: range.start, lt: range.end },
						...(serviceId ? { serviceId } : {}),
						...(ownerId ? { ownerId } : {}),
					},
					select: { amount: true, wonAt: true },
				}),
			]);
			const months = Array.from({ length: 12 }, (_, i) => monthKey(new Date(Date.UTC(year, i, 1))));
			return {
				year,
				months: months.map((m) => {
					const monthGoals = goals.filter((g) => monthKey(g.month) === m);
					// Total: a meta sem linha vale; se não houver, soma as linhas
					const pick = (field: "amount" | "count") => {
						const value = (g: (typeof goals)[number]) => (field === "amount" ? Number(g.amount) : (g.count ?? 0));
						const overall = sum(monthGoals.filter((g) => g.line === "").map(value));
						return overall || sum(monthGoals.map(value));
					};
					const list = won.filter((d) => d.wonAt && localMonthKey(d.wonAt, tz) === m);
					return {
						month: m,
						goal: pick("amount"),
						goalCount: pick("count"),
						won: sum(list.map((d) => Number(d.amount))),
						wonCount: list.length,
					};
				}),
			};
		}),
	);
	return ok(res, { serviceId, years: rows });
});

/**
 * Reuniões do período: números (agendadas, realizadas, não realizadas, reagendadas), evolução por semana ou mês,
 * canal, por executivo e a lista para abrir cada grupo.
 */
dashboardRouter.get("/meetings", async (req, res) => {
	const tz = env.APP_TIMEZONE;
	const now = new Date();
	const period = resolvePeriod(req.query.period ?? "90", now, tz);
	const ownerId = isManager(req.user) ? (req.query.ownerId ? String(req.query.ownerId) : undefined) : req.user.id;
	const serviceId = serviceOf(req);
	const range = (start: Date, end: Date): Prisma.ActivityWhereInput => ({
		type: "MEETING",
		...(ownerId ? { assigneeId: ownerId } : {}),
		...(serviceId ? { deal: { serviceId } } : {}),
		OR: [{ dueAt: { gte: start, lt: end } }, { dueAt: null, createdAt: { gte: start, lt: end } }],
	});
	// Quando o período chega até hoje, as reuniões já agendadas para os próximos 60 dias entram como "por vir"
	const end = period.end.getTime() >= now.getTime() - 60_000 ? new Date(now.getTime() + 60 * DAY) : period.end;
	const [rows, previous, users] = await Promise.all([
		prisma.activity.findMany({
			where: range(period.start, end),
			select: {
				id: true,
				title: true,
				dueAt: true,
				createdAt: true,
				completedAt: true,
				meetingChannel: true,
				meetingKind: true,
				rescheduledCount: true,
				noShow: true,
				assigneeId: true,
				authorId: true,
				deal: { select: { id: true, company: { select: { name: true } }, service: { select: { name: true } } } },
			},
			orderBy: { dueAt: "desc" },
		}),
		prisma.activity.findMany({
			where: range(lastYear(period.start), lastYear(period.end)),
			select: {
				dueAt: true,
				createdAt: true,
				completedAt: true,
				meetingChannel: true,
				rescheduledCount: true,
				noShow: true,
			},
		}),
		prisma.user.findMany({ select: { id: true, name: true, color: true } }),
	]);
	const when = (r: { dueAt: Date | null; createdAt: Date }) => r.dueAt ?? r.createdAt;
	const status = (r: (typeof rows)[number]) =>
		r.noShow ? "noShow" : r.completedAt ? "held" : when(r) < now ? "notHeld" : "upcoming";
	const group = period.days > 120 ? "month" : "week";
	const bucket = (d: Date) => (group === "month" ? localMonthKey(d, tz) : localWeekKey(d, tz));
	const buckets: string[] = [];
	for (let t = period.start.getTime(); t <= period.end.getTime(); t += DAY) {
		const key = bucket(new Date(t));
		if (!buckets.includes(key)) buckets.push(key);
	}
	const past = rows.filter((r) => when(r) <= period.end);
	return ok(res, {
		period: period.key,
		group,
		stats: meetingStats(rows, now),
		previous: meetingStats(previous, lastYear(now)),
		series: buckets.map((key) => {
			const list = past.filter((r) => bucket(when(r)) === key);
			return {
				period: key,
				scheduled: list.length,
				held: list.filter((r) => r.completedAt && !r.noShow).length,
				noShow: list.filter((r) => r.noShow).length,
				notHeld: list.filter((r) => !r.completedAt && when(r) < now).length,
			};
		}),
		byUser: users
			.map((user) => {
				const list = rows.filter((r) => (r.assigneeId ?? r.authorId) === user.id);
				return {
					user,
					scheduled: list.length,
					held: list.filter((r) => status(r) === "held").length,
					noShow: list.filter((r) => status(r) === "noShow").length,
					notHeld: list.filter((r) => status(r) === "notHeld").length,
					upcoming: list.filter((r) => status(r) === "upcoming").length,
					rescheduled: list.filter((r) => r.rescheduledCount > 0).length,
				};
			})
			.filter((u) => u.scheduled > 0)
			.sort((a, b) => b.held - a.held),
		items: rows.slice(0, 500).map((r) => ({
			id: r.id,
			title: r.title,
			date: when(r),
			status: status(r),
			channel: r.meetingChannel,
			kind: r.meetingKind,
			rescheduledCount: r.rescheduledCount,
			deal: r.deal,
			user: users.find((u) => u.id === (r.assigneeId ?? r.authorId)) ?? null,
		})),
	});
});
