import { Router } from "express";
import { env } from "../../config/env.js";
import type { Prisma } from "../../lib/db.js";
import { HttpError, ok } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { getSettings } from "../../lib/settings.js";
import { localMonthKey, localMonthRange, localYearRange, zonedParts } from "../../lib/time.js";
import { isManager } from "../../middlewares/auth.js";
import { parsePricing } from "../catalog/pricing.js";
import { getStageProbabilityInfo } from "../goals/goals.routes.js";
import { handoffMetrics } from "../handoffs/handoffs.metrics.js";
import { acquisitionInsights } from "./acquisition.js";
import { leadChannel } from "./channels.js";
import { concentrationInsights } from "./concentration.js";
import { pipelineCoverage } from "./coverage.js";
import { hygieneSummary } from "./hygiene.js";
import { STALLED_DAYS, daysSince, monthKey, weightedAmount } from "./metrics.js";
import { resolvePeriod } from "./period.js";
import { addMonths, forecastHorizons, revenueForecast, revenueSplit } from "./revenue.js";
import { slaInsights } from "./sla.js";

/**
 * Indicadores da lista de requisitos dos painéis (vendedor, gestor e diretoria):
 * SLA, higiene, perdas cruzadas, forecast por tipo de receita, cobertura, CAC/payback, concentração e handoff.
 */
export const insightsRouter = Router();

const DAY = 24 * 60 * 60 * 1000;
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const serviceOf = (req: { query: Record<string, unknown> }) => Number(req.query.serviceId) || undefined;
const ownerOf = (req: { query: Record<string, unknown>; user: Express.Request["user"] }) =>
	isManager(req.user) ? (req.query.ownerId ? String(req.query.ownerId) : undefined) : req.user.id;
function requireManagerView(user: Express.Request["user"]) {
	if (!isManager(user)) throw new HttpError(403, "Painel disponível para gestores e diretoria");
}

const CONTACT_TYPES = ["CALL", "EMAIL", "WHATSAPP", "MEETING", "FOLLOW_UP"] as const;

const dealCard = {
	id: true,
	stage: true,
	status: true,
	amount: true,
	expectedMonth: true,
	stageChangedAt: true,
	createdAt: true,
	company: { select: { id: true, name: true } },
	service: { select: { id: true, name: true, line: true } },
	owner: { select: { id: true, name: true, color: true } },
} satisfies Prisma.DealSelect;
type DealCard = Prisma.DealGetPayload<{ select: typeof dealCard }>;
const plain = (d: DealCard) => ({ ...d, amount: Number(d.amount) });

/** Meta total de um mês: a meta sem linha vale; se não houver, soma as linhas. */
function monthGoal(goals: { month: Date; line: string; amount: unknown }[], key: string) {
	const list = goals.filter((g) => monthKey(g.month) === key);
	const overall = sum(list.filter((g) => g.line === "").map((g) => Number(g.amount)));
	return overall || sum(list.map((g) => Number(g.amount)));
}

// ---------------------------------------------------------------- SLA de resposta e primeira reunião

insightsRouter.get("/sla", async (req, res) => {
	const now = new Date();
	const period = resolvePeriod(req.query.period ?? "90", now, env.APP_TIMEZONE);
	const ownerId = ownerOf(req);
	const serviceId = serviceOf(req);
	const [settings, deals] = await Promise.all([
		getSettings(),
		prisma.deal.findMany({
			where: {
				createdAt: { gte: period.start, lt: period.end },
				...(ownerId ? { ownerId } : {}),
				...(serviceId ? { serviceId } : {}),
			},
			select: {
				...dealCard,
				source: true,
				eventId: true,
				partnerId: true,
				touches: { select: { source: true, medium: true }, orderBy: { createdAt: "asc" }, take: 1 },
				activities: {
					where: {
						type: { in: [...CONTACT_TYPES] },
						noShow: false,
						OR: [{ completedAt: { not: null } }, { type: "MEETING" }],
					},
					select: { type: true, completedAt: true, dueAt: true, createdAt: true },
				},
			},
		}),
	]);
	const rows = deals.map((d) => {
		const contacts = d.activities.filter((a) => a.completedAt).map((a) => (a.completedAt as Date).getTime());
		const meetings = d.activities.filter((a) => a.type === "MEETING").map((a) => (a.dueAt ?? a.createdAt).getTime());
		return {
			id: d.id,
			createdAt: d.createdAt,
			firstContactAt: contacts.length ? new Date(Math.min(...contacts)) : null,
			firstMeetingAt: meetings.length ? new Date(Math.min(...meetings)) : null,
			owner: d.owner?.name ?? "Sem responsável",
			channel: leadChannel({ ...d, touch: d.touches[0] ?? null }),
			service: d.service.name,
			status: d.status,
		};
	});
	const insights = slaInsights(rows, settings.slaFirstContactHours, settings.slaFirstMeetingDays, now);
	const byId = new Map(deals.map((d) => [d.id, plain(d)]));
	return ok(res, {
		period: period.key,
		...insights,
		breached: insights.breached.slice(0, 50).map((b) => ({ ...b, deal: byId.get(b.id) })),
	});
});

// ---------------------------------------------------------------- Higiene dos dados

insightsRouter.get("/hygiene", async (req, res) => {
	const now = new Date();
	const ownerId = ownerOf(req);
	const serviceId = serviceOf(req);
	const where: Prisma.DealWhereInput = {
		status: "OPEN",
		...(ownerId ? { ownerId } : {}),
		...(serviceId ? { serviceId } : {}),
	};
	const [deals, withNext, users, wonWithoutHandoff] = await Promise.all([
		prisma.deal.findMany({ where, select: { ...dealCard, ownerId: true } }),
		prisma.activity.groupBy({ by: ["dealId"], where: { completedAt: null, dueAt: { gte: now }, deal: where } }),
		prisma.user.findMany({ select: { id: true, name: true, color: true } }),
		prisma.deal.findMany({
			where: {
				status: "WON",
				handoff: null,
				wonAt: { gte: new Date(now.getTime() - 365 * DAY) },
				...(ownerId ? { ownerId } : {}),
				...(serviceId ? { serviceId } : {}),
			},
			select: { ...dealCard, wonAt: true },
			orderBy: { wonAt: "desc" },
			take: 50,
		}),
	]);
	const next = new Set(withNext.map((a) => a.dealId));
	const summary = hygieneSummary(
		deals.map((d) => ({ ...plain(d), hasNextStep: next.has(d.id), ownerId: d.ownerId })),
		now,
	);
	const byId = new Map(deals.map((d) => [d.id, plain(d)]));
	const list = (ids: number[]) =>
		ids
			.map((id) => byId.get(id))
			.filter((d) => !!d)
			.map((d) => ({ ...d, daysInStage: daysSince(d.stageChangedAt, now), stalledLimit: STALLED_DAYS[d.stage] }))
			.sort((a, b) => b.amount - a.amount)
			.slice(0, 50);
	return ok(res, {
		total: summary.total,
		byOwner: summary.byOwner
			.map((o) => ({ ...o, user: users.find((u) => u.id === o.ownerId) ?? null }))
			.sort((a, b) => b.open - a.open),
		lists: {
			noNextStep: list(summary.ids.noNextStep),
			noAmount: list(summary.ids.noAmount),
			noExpectedMonth: list(summary.ids.noExpectedMonth),
			stalled: list(summary.ids.stalled),
		},
		wonWithoutHandoff: wonWithoutHandoff.map(plain),
	});
});

// ---------------------------------------------------------------- Motivos de perda por produto, segmento e vendedor

insightsRouter.get("/losses", async (req, res) => {
	requireManagerView(req.user);
	const period = resolvePeriod(req.query.period ?? "365", new Date(), env.APP_TIMEZONE);
	const serviceId = serviceOf(req);
	const deals = await prisma.deal.findMany({
		where: { status: "DECLINED", closedAt: { gte: period.start, lt: period.end }, ...(serviceId ? { serviceId } : {}) },
		select: {
			declineReason: true,
			amount: true,
			service: { select: { name: true } },
			company: { select: { segment: true } },
			owner: { select: { name: true } },
		},
	});
	const reasonOf = (d: (typeof deals)[number]) => d.declineReason ?? "NONE";
	const matrix = (key: (d: (typeof deals)[number]) => string) =>
		[...new Set(deals.map(key))]
			.map((name) => {
				const list = deals.filter((d) => key(d) === name);
				const reasons: Record<string, number> = {};
				for (const d of list) reasons[reasonOf(d)] = (reasons[reasonOf(d)] ?? 0) + 1;
				return { name, total: list.length, amount: sum(list.map((d) => Number(d.amount))), reasons };
			})
			.sort((a, b) => b.total - a.total);
	const totals: Record<string, { count: number; amount: number }> = {};
	for (const d of deals) {
		const r = totals[reasonOf(d)] ?? { count: 0, amount: 0 };
		totals[reasonOf(d)] = r;
		r.count++;
		r.amount += Number(d.amount);
	}
	return ok(res, {
		period: period.key,
		total: deals.length,
		reasons: Object.entries(totals)
			.map(([reason, v]) => ({ reason, ...v }))
			.sort((a, b) => b.count - a.count),
		byService: matrix((d) => d.service.name),
		bySegment: matrix((d) => d.company.segment?.trim() || "Sem segmento"),
		byOwner: matrix((d) => d.owner?.name ?? "Sem responsável"),
	});
});

// ---------------------------------------------------------------- Forecast por tipo de receita (3, 6 e 12 meses)

insightsRouter.get("/forecast", async (req, res) => {
	const tz = env.APP_TIMEZONE;
	const now = new Date();
	const serviceId = serviceOf(req);
	const ownerId = isManager(req.user) ? (req.query.ownerId ? String(req.query.ownerId) : undefined) : req.user.id;
	const start = localMonthKey(now, tz);
	const year = zonedParts(now, tz).year;
	const yearRange = localYearRange(year, tz);
	const scope: Prisma.DealWhereInput = { ...(serviceId ? { serviceId } : {}), ...(ownerId ? { ownerId } : {}) };
	const [probabilityInfo, deals, goals] = await Promise.all([
		getStageProbabilityInfo(),
		prisma.deal.findMany({
			where: {
				...scope,
				OR: [{ status: "OPEN" }, { status: "WON", wonAt: { gte: new Date(now.getTime() - 5 * 365 * DAY) } }],
			},
			select: {
				...dealCard,
				wonAt: true,
				pricing: true,
				service: { select: { id: true, name: true, line: true, pricingModel: true } },
			},
		}),
		prisma.goal.findMany({
			where: {
				month: { gte: new Date(Date.UTC(year, 0, 1)) },
				userId: ownerId ?? "",
				serviceId: serviceId ?? 0,
			},
		}),
	]);
	const probabilities = probabilityInfo.values;
	const rows = deals.map((d) => {
		const amount = Number(d.amount);
		const split = revenueSplit(d.service.pricingModel, parsePricing(d.service.pricingModel, d.pricing), amount);
		const month =
			d.status === "WON"
				? d.wonAt
					? localMonthKey(d.wonAt, tz)
					: null
				: d.expectedMonth
					? // Previsão atrasada (mês já passou) entra no mês atual
						monthKey(d.expectedMonth) < start
						? start
						: monthKey(d.expectedMonth)
					: null;
		return { deal: d, amount, split, month };
	});
	const forecast = revenueForecast(
		rows.map((r) => ({ status: r.deal.status, stage: r.deal.stage, amount: r.amount, month: r.month, split: r.split })),
		probabilities,
		start,
		12,
	);
	// Realizado no ano por tipo (pela data do ganho) x meta
	const wonYear = rows.filter(
		(r) => r.deal.status === "WON" && r.deal.wonAt && r.deal.wonAt >= yearRange.start && r.deal.wonAt < yearRange.end,
	);
	const months = Array.from({ length: 12 }, (_, i) => addMonths(`${year}-01`, i));
	const open = rows.filter((r) => r.deal.status === "OPEN");
	return ok(res, {
		start,
		probabilities: { mode: probabilityInfo.mode, usesDefaults: probabilityInfo.usesDefaults, values: probabilities },
		months: forecast.map((m) => ({ ...m, goal: monthGoal(goals, m.month) })),
		horizons: forecastHorizons(forecast).map((h) => ({
			...h,
			goal: sum(forecast.slice(0, h.months).map((m) => monthGoal(goals, m.month))),
		})),
		realized: {
			year,
			goal: sum(months.map((m) => monthGoal(goals, m))),
			recurring: sum(wonYear.map((r) => r.split.recurring)),
			delivery: sum(wonYear.map((r) => r.split.delivery)),
			successFee: sum(wonYear.map((r) => r.split.successFee)),
			total: sum(wonYear.map((r) => r.amount)),
			byMonth: months.map((m) => {
				const list = wonYear.filter((r) => r.month === m);
				return {
					month: m,
					goal: monthGoal(goals, m),
					recurring: sum(list.map((r) => r.split.recurring)),
					delivery: sum(list.map((r) => r.split.delivery)),
					successFee: sum(list.map((r) => r.split.successFee)),
				};
			}),
		},
		noExpectedMonth: open.filter((r) => !r.month).length,
		topDeals: open
			.filter((r) => r.month && r.month <= addMonths(start, 2))
			.map((r) => ({
				...plain(r.deal),
				weighted: weightedAmount({ amount: r.amount, stage: r.deal.stage }, probabilities),
				successFee: r.split.successFee,
				month: r.month,
			}))
			.sort((a, b) => b.weighted - a.weighted)
			.slice(0, 10),
	});
});

// ---------------------------------------------------------------- Cobertura de pipeline

insightsRouter.get("/coverage", async (req, res) => {
	requireManagerView(req.user);
	const tz = env.APP_TIMEZONE;
	const now = new Date();
	const serviceId = serviceOf(req);
	const today = zonedParts(now, tz);
	const scope = String(req.query.scope ?? "quarter");
	const firstMonth = scope === "year" ? 1 : scope === "month" ? today.month : Math.floor((today.month - 1) / 3) * 3 + 1;
	const lastMonth = scope === "year" ? 12 : scope === "month" ? today.month : firstMonth + 2;
	const start = localMonthRange(today.year, firstMonth, tz).start;
	const monthKeys = Array.from({ length: lastMonth - firstMonth + 1 }, (_, i) =>
		addMonths(`${today.year}-${String(firstMonth).padStart(2, "0")}`, i),
	);
	const lastKey = monthKeys[monthKeys.length - 1];
	const [probabilityInfo, goals, won, open] = await Promise.all([
		getStageProbabilityInfo(),
		prisma.goal.findMany({
			where: {
				month: { gte: new Date(`${monthKeys[0]}-01T00:00:00Z`), lte: new Date(`${lastKey}-01T00:00:00Z`) },
				userId: "",
				serviceId: serviceId ?? 0,
			},
		}),
		prisma.deal.aggregate({
			where: { status: "WON", wonAt: { gte: start, lte: now }, ...(serviceId ? { serviceId } : {}) },
			_sum: { amount: true },
		}),
		prisma.deal.findMany({ where: { status: "OPEN", ...(serviceId ? { serviceId } : {}) }, select: dealCard }),
	]);
	const goal = sum(monthKeys.map((m) => monthGoal(goals, m)));
	const wonAmount = Number(won._sum.amount ?? 0);
	// Pipeline com previsão de fechar até o fim do período (previsões atrasadas contam; sem mês previsto fica de fora)
	const inScope = open.filter((d) => d.expectedMonth && monthKey(d.expectedMonth) <= lastKey).map(plain);
	const coverage = pipelineCoverage(
		inScope.map((d) => ({
			id: d.id,
			stage: d.stage,
			amount: d.amount,
			weighted: weightedAmount(d, probabilityInfo.values),
			companyId: d.company.id,
			company: d.company.name,
		})),
		Math.max(0, goal - wonAmount),
	);
	const byId = new Map(inScope.map((d) => [d.id, d]));
	return ok(res, {
		scope,
		months: monthKeys,
		goal,
		won: wonAmount,
		...coverage,
		topDeals: coverage.topDeals.map((d) => ({ ...byId.get(d.id), weighted: d.weighted })),
		withoutExpectedMonth: open.filter((d) => !d.expectedMonth).length,
	});
});

// ---------------------------------------------------------------- CAC, payback e retorno de produto novo

insightsRouter.get("/acquisition", async (req, res) => {
	requireManagerView(req.user);
	const tz = env.APP_TIMEZONE;
	const now = new Date();
	const current = localMonthKey(now, tz);
	const year = Number(req.query.year) || null;
	const months = year
		? Array.from({ length: 12 }, (_, i) => addMonths(`${year}-01`, i)).filter((m) => m <= current)
		: Array.from({ length: 12 }, (_, i) => addMonths(current, i - 11));
	const [investments, events, wins, services] = await Promise.all([
		prisma.investment.findMany(),
		prisma.event.findMany({
			where: { startsAt: { not: null } },
			select: { startsAt: true, ticketCost: true, travelCost: true, hotelCost: true, otherCost: true },
		}),
		prisma.deal.findMany({
			where: { status: "WON", wonAt: { not: null } },
			select: {
				id: true,
				companyId: true,
				amount: true,
				wonAt: true,
				pricing: true,
				source: true,
				eventId: true,
				partnerId: true,
				serviceId: true,
				service: { select: { pricingModel: true } },
				touches: { select: { source: true, medium: true }, orderBy: { createdAt: "asc" }, take: 1 },
			},
			orderBy: { wonAt: "asc" },
		}),
		prisma.service.findMany({ select: { id: true, name: true, marginPercent: true } }),
	]);
	const firstWin = new Map<number, number>();
	for (const w of wins) if (!firstWin.has(w.companyId)) firstWin.set(w.companyId, w.id);
	const eventCosts = events
		.map((e) => ({
			month: localMonthKey(e.startsAt as Date, tz),
			kind: "EVENT",
			channel: "Feiras e eventos",
			serviceId: null,
			amount: Number(e.ticketCost) + Number(e.travelCost) + Number(e.hotelCost) + Number(e.otherCost),
		}))
		.filter((e) => e.amount > 0);
	const insights = acquisitionInsights(
		[
			...investments.map((i) => ({
				month: monthKey(i.month),
				kind: i.kind,
				channel: i.channel,
				serviceId: i.serviceId,
				amount: Number(i.amount),
			})),
			...eventCosts,
		],
		wins.map((w) => {
			const amount = Number(w.amount);
			const split = revenueSplit(w.service.pricingModel, parsePricing(w.service.pricingModel, w.pricing), amount);
			return {
				month: localMonthKey(w.wonAt as Date, tz),
				channel: leadChannel({ ...w, touch: w.touches[0] ?? null }),
				serviceId: w.serviceId,
				amount,
				monthlyRevenue: split.monthly > 0 ? split.monthly + (split.delivery + split.successFee) / 12 : amount / 12,
				isNewClient: firstWin.get(w.companyId) === w.id,
			};
		}),
		services.map((s) => ({
			id: s.id,
			name: s.name,
			marginPercent: s.marginPercent === null ? null : Number(s.marginPercent),
		})),
		months,
	);
	return ok(res, { months, ...insights });
});

// ---------------------------------------------------------------- Concentração de receita e retenção/expansão

insightsRouter.get("/concentration", async (req, res) => {
	requireManagerView(req.user);
	const now = new Date();
	const serviceId = serviceOf(req);
	const [wins, canceled] = await Promise.all([
		prisma.deal.findMany({
			where: { status: "WON", wonAt: { not: null }, ...(serviceId ? { serviceId } : {}) },
			select: { companyId: true, amount: true, wonAt: true, company: { select: { name: true } } },
		}),
		prisma.company.findMany({ where: { health: "CANCELED" }, select: { id: true } }),
	]);
	const current = { start: new Date(now.getTime() - 365 * DAY), end: now };
	const previous = { start: new Date(now.getTime() - 730 * DAY), end: current.start };
	return ok(
		res,
		concentrationInsights(
			wins.map((w) => ({
				companyId: w.companyId,
				company: w.company.name,
				amount: Number(w.amount),
				wonAt: w.wonAt as Date,
			})),
			current,
			previous,
			new Set(canceled.map((c) => c.id)),
		),
	);
});

// ---------------------------------------------------------------- Handoff: prometido x entregue, margem e satisfação

insightsRouter.get("/handoffs", async (req, res) => {
	const now = new Date();
	const ownerId = ownerOf(req);
	const serviceId = serviceOf(req);
	const rows = await prisma.handoff.findMany({
		where: { deal: { ...(ownerId ? { ownerId } : {}), ...(serviceId ? { serviceId } : {}) } },
		include: { deal: { select: { ...dealCard, wonAt: true } } },
		orderBy: { promisedAt: "asc" },
	});
	const toRow = (h: (typeof rows)[number]) => ({
		scopeStatus: h.scopeStatus,
		promisedAt: h.promisedAt,
		startedAt: h.startedAt,
		deliveredAt: h.deliveredAt,
		wonAt: h.deal.wonAt,
		successFeeEstimate: Number(h.successFeeEstimate),
		successFeeActual: h.successFeeActual === null ? null : Number(h.successFeeActual),
		marginPlanned: h.marginPlanned === null ? null : Number(h.marginPlanned),
		marginActual: h.marginActual === null ? null : Number(h.marginActual),
		satisfaction: h.satisfaction,
		amount: Number(h.deal.amount),
	});
	const services = [...new Set(rows.map((h) => h.deal.service.name))];
	return ok(res, {
		...handoffMetrics(rows.map(toRow), now),
		byService: services
			.map((service) => {
				const list = rows.filter((h) => h.deal.service.name === service);
				return { service, ...handoffMetrics(list.map(toRow), now) };
			})
			.sort((a, b) => b.total - a.total),
		pending: rows
			.filter((h) => h.scopeStatus === "PENDING")
			.slice(0, 50)
			.map((h) => ({
				id: h.id,
				promisedAt: h.promisedAt,
				deliveryOwner: h.deliveryOwner,
				late: !h.deliveredAt && h.promisedAt < now,
				deal: plain(h.deal),
			})),
	});
});
