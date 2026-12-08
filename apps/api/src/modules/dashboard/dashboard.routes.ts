import type { LeadStage, Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { requireRole } from "../../middlewares/auth.js";
import { FIRST_CONTACT_SLA_MINUTES } from "../integrations/inbound.service.js";
import { userSummarySelect } from "../leads/leads.include.js";
import {
	DAY,
	GOALS_KEY,
	STAGE_ORDER,
	STAGE_PROBABILITIES_KEY,
	STALE_DAYS_BY_STAGE,
	average,
	bottlenecks,
	dayKey,
	firstContactStats,
	goalsBodySchema,
	isStale,
	monthKey,
	monthSchema,
	readGoals,
	readStageProbabilities,
	stageProbabilitiesSchema,
	stageVelocity,
	startOfWeek,
	trialStats,
	utmOrigins,
	weightedPipeline,
} from "./dashboard.metrics.js";

export const dashboardRouter = Router();

/** Contatos registrados pelo vendedor (a reunião conta quando é concluída). */
const CONTACT_TYPES = ["CALL", "EMAIL", "WHATSAPP"] as const;
/** O que conta como "toque" no lead para o indicador de leads esquecidos. */
const TOUCH_TYPES = ["NOTE", "CALL", "EMAIL", "WHATSAPP", "MEETING"] as const;

const querySchema = z.object({
	days: z.coerce
		.number()
		.int()
		.refine((v) => [7, 30, 90, 365].includes(v), "Período inválido")
		.default(30),
	ownerId: z.string().optional(),
});

const sumValue = (rows: { estimatedValue: Prisma.Decimal | number | null }[]) =>
	rows.reduce((acc, r) => acc + Number(r.estimatedValue ?? 0), 0);
const idsOf = (rows: { id: number }[]) => rows.map((r) => r.id);
const uniqueIds = (ids: number[]) => [...new Set(ids)];

async function readSetting(key: string) {
	return (await prisma.setting.findUnique({ where: { key } }))?.value ?? null;
}

async function writeSetting(key: string, value: Prisma.InputJsonValue) {
	await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

// Probabilidade de cada etapa, usada no pipeline ponderado (gestão edita)
dashboardRouter.get("/stage-probabilities", async (_req, res) => {
	return ok(res, readStageProbabilities(await readSetting(STAGE_PROBABILITIES_KEY)));
});

dashboardRouter.put("/stage-probabilities", requireRole("ADMIN", "MANAGER"), async (req, res) => {
	const body = parse(stageProbabilitiesSchema, req.body);
	await writeSetting(STAGE_PROBABILITIES_KEY, body);
	return ok(res, body);
});

// Metas do mês por vendedor (gestão define)
dashboardRouter.get("/goals", async (req, res) => {
	const { month } = parse(z.object({ month: monthSchema.default(monthKey(new Date())) }), req.query);
	return ok(res, { month, goals: readGoals(await readSetting(GOALS_KEY), month) });
});

dashboardRouter.put("/goals", requireRole("ADMIN", "MANAGER"), async (req, res) => {
	const { month, goals } = parse(goalsBodySchema, req.body);
	const saved = await readSetting(GOALS_KEY);
	const all = saved && typeof saved === "object" && !Array.isArray(saved) ? { ...saved } : {};
	const kept = goals.filter((g) => g.sales > 0 || g.revenue > 0);
	if (kept.length) Object.assign(all, { [month]: kept });
	else delete (all as Record<string, unknown>)[month];
	await writeSetting(GOALS_KEY, all as Prisma.InputJsonValue);
	return ok(res, { month, goals: kept });
});

dashboardRouter.get("/", async (req, res) => {
	const { days, ownerId } = parse(querySchema, req.query);
	const now = new Date();
	const since = new Date(now.getTime() - days * DAY);
	const prevSince = new Date(since.getTime() - days * DAY);
	const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
	const weekStart = startOfWeek(now);
	const prevWeekStart = new Date(weekStart.getTime() - 7 * DAY);
	// Parceiros ficam fora do funil e das vendas
	const ownerFilter: Prisma.LeadWhereInput = ownerId ? { ownerId, kind: "PROSPECT" } : { kind: "PROSPECT" };

	const [
		createdLeads,
		prevCreatedCount,
		wonLeads,
		prevWonLeads,
		lostLeads,
		prevLostCount,
		openLeads,
		meetings,
		prevMeetingsCount,
		trials,
		activeTrials,
		users,
		myOpenTasks,
		customers,
		featureLeads,
		nurturingCount,
		movedLeads,
		contacts,
		referrals,
		wonThisMonth,
		probabilitiesSetting,
		goalsSetting,
	] = await Promise.all([
		prisma.lead.findMany({
			where: { ...ownerFilter, createdAt: { gte: since } },
			select: {
				id: true,
				stage: true,
				status: true,
				source: true,
				channel: true,
				howArrived: true,
				campaign: { select: { id: true, name: true } },
				createdAt: true,
				firstContactAt: true,
				ownerId: true,
				utmSource: true,
				utmMedium: true,
				utmCampaign: true,
				estimatedValue: true,
				stageEvents: { select: { toStage: true } },
			},
		}),
		prisma.lead.count({ where: { ...ownerFilter, createdAt: { gte: prevSince, lt: since } } }),
		prisma.lead.findMany({
			where: { ...ownerFilter, status: "WON", wonAt: { gte: since } },
			select: {
				id: true,
				name: true,
				companyName: true,
				plan: true,
				billingCycle: true,
				ownerId: true,
				estimatedValue: true,
				createdAt: true,
				wonAt: true,
				campaign: { select: { id: true, name: true } },
				owner: { select: userSummarySelect },
				stageEvents: {
					where: { toStatus: "WON" },
					orderBy: { createdAt: "desc" },
					take: 1,
					select: { user: { select: userSummarySelect } },
				},
			},
			orderBy: { wonAt: "desc" },
		}),
		prisma.lead.findMany({
			where: { ...ownerFilter, status: "WON", wonAt: { gte: prevSince, lt: since } },
			select: { estimatedValue: true, createdAt: true, wonAt: true },
		}),
		prisma.lead.findMany({
			where: { ...ownerFilter, status: "LOST", lostAt: { gte: since } },
			select: { id: true, lostReason: true },
		}),
		prisma.lead.count({ where: { ...ownerFilter, status: "LOST", lostAt: { gte: prevSince, lt: since } } }),
		prisma.lead.findMany({
			where: { ...ownerFilter, status: "OPEN" },
			select: {
				id: true,
				stage: true,
				ownerId: true,
				estimatedValue: true,
				createdAt: true,
				cadenceStartedAt: true,
				expectedCloseMonth: true,
				expectedCloseChanges: true,
				activities: {
					where: { type: { in: [...TOUCH_TYPES] } },
					orderBy: { createdAt: "desc" },
					take: 1,
					select: { createdAt: true },
				},
			},
		}),
		prisma.activity.findMany({
			where: { type: "MEETING", createdAt: { gte: since }, ...(ownerId ? { assigneeId: ownerId } : {}) },
			select: { id: true, assigneeId: true, leadId: true },
		}),
		prisma.activity.count({
			where: { type: "MEETING", createdAt: { gte: prevSince, lt: since }, ...(ownerId ? { assigneeId: ownerId } : {}) },
		}),
		// Trials iniciados no período e no anterior (para a comparação)
		prisma.trial.findMany({
			where: { createdAt: { gte: prevSince }, ...(ownerId ? { lead: { ownerId } } : {}) },
			select: {
				leadId: true,
				status: true,
				startDate: true,
				endDate: true,
				createdAt: true,
				checklist: { select: { title: true, done: true } },
				lead: { select: { wonAt: true, lostAt: true } },
			},
		}),
		prisma.trial.findMany({
			where: { status: "ACTIVE", ...(ownerId ? { lead: { ownerId } } : {}) },
			orderBy: { endDate: "asc" },
			include: {
				checklist: { select: { done: true } },
				lead: {
					select: {
						id: true,
						name: true,
						companyName: true,
						estimatedValue: true,
						owner: { select: userSummarySelect },
					},
				},
			},
		}),
		prisma.user.findMany({ where: { active: true }, select: userSummarySelect, orderBy: { name: "asc" } }),
		prisma.activity.findMany({
			where: { assigneeId: req.user.id, completedAt: null, type: { in: ["TASK", "MEETING"] } },
			select: { dueAt: true },
		}),
		// Pós-venda e receita recorrente: todos os clientes ganhos
		prisma.lead.findMany({
			where: { ...ownerFilter, status: "WON" },
			select: { id: true, health: true, churnedAt: true, churnReason: true, estimatedValue: true, wonAt: true },
		}),
		// Relatório para produto: todas as funcionalidades pedidas, sem recorte de período
		prisma.lead.findMany({
			where: { ...ownerFilter, requestedFeatures: { isEmpty: false } },
			select: { id: true, requestedFeatures: true, status: true, estimatedValue: true },
		}),
		prisma.lead.count({ where: { ...ownerFilter, status: "NURTURING" } }),
		// Velocidade: leads que mudaram de etapa ou status no período, com o histórico completo
		prisma.lead.findMany({
			where: { ...ownerFilter, stageEvents: { some: { createdAt: { gte: since } } } },
			select: {
				id: true,
				createdAt: true,
				stage: true,
				stageEvents: {
					orderBy: { createdAt: "asc" },
					select: { fromStage: true, toStage: true, toStatus: true, createdAt: true },
				},
			},
		}),
		// Atividade: contatos desta semana e da anterior
		prisma.activity.findMany({
			where: {
				lead: { kind: "PROSPECT" },
				OR: [
					{ type: { in: [...CONTACT_TYPES] }, createdAt: { gte: prevWeekStart } },
					{ type: "MEETING", completedAt: { gte: prevWeekStart } },
				],
			},
			select: { type: true, leadId: true, authorId: true, assigneeId: true, createdAt: true, completedAt: true },
		}),
		// Parceiros: indicações do período, vendas do período e remuneração ainda pendente
		prisma.lead.findMany({
			where: {
				...ownerFilter,
				referredById: { not: null },
				OR: [{ createdAt: { gte: since } }, { wonAt: { gte: since } }, { commissionStatus: "PENDING" }],
			},
			select: {
				id: true,
				status: true,
				createdAt: true,
				wonAt: true,
				estimatedValue: true,
				commissionAmount: true,
				commissionStatus: true,
				referredBy: { select: { id: true, name: true, companyName: true } },
			},
		}),
		// Metas: vendas do mês corrente
		prisma.lead.findMany({
			where: { ...ownerFilter, status: "WON", wonAt: { gte: monthStart } },
			select: { id: true, ownerId: true, estimatedValue: true },
		}),
		readSetting(STAGE_PROBABILITIES_KEY),
		readSetting(GOALS_KEY),
	]);

	// Funil: quantos leads criados no período chegaram a cada etapa (ou passaram dela)
	const funnel = STAGE_ORDER.map((stage) => ({ stage, count: 0, ids: [] as number[] }));
	for (const lead of createdLeads) {
		const reached = new Set<LeadStage>([lead.stage, ...lead.stageEvents.map((e) => e.toStage)]);
		const maxIndex = Math.max(...[...reached].map((s) => STAGE_ORDER.indexOf(s)));
		for (let i = 0; i <= maxIndex; i++) {
			funnel[i].count++;
			funnel[i].ids.push(lead.id);
		}
	}
	const wonFromCohort = createdLeads.filter((l) => l.status === "WON");

	const pipeline = STAGE_ORDER.map((stage) => {
		const rows = openLeads.filter((l) => l.stage === stage);
		return { stage, count: rows.length, value: sumValue(rows), ids: idsOf(rows) };
	});

	type GroupRow = { count: number; won: number; ids: number[]; wonIds: number[] };
	function groupBy<K extends string, T extends Record<K, unknown>>(
		key: K,
		build: (lead: (typeof createdLeads)[number]) => T,
	) {
		const map = new Map<unknown, T & GroupRow>();
		for (const lead of createdLeads) {
			const base = build(lead);
			const entry = map.get(base[key]) ?? { ...base, count: 0, won: 0, ids: [], wonIds: [] };
			entry.count++;
			entry.ids.push(lead.id);
			if (lead.status === "WON") {
				entry.won++;
				entry.wonIds.push(lead.id);
			}
			map.set(base[key], entry);
		}
		return [...map.values()].sort((a, b) => b.count - a.count);
	}
	const sources = groupBy("source", (l) => ({ source: l.source }));
	const channels = groupBy("channel", (l) => ({ channel: l.channel }));
	const arrivals = groupBy("howArrived", (l) => ({ howArrived: l.howArrived }));

	// Por campanha: leads que entraram no período e vendas fechadas no período
	type CampaignRow = {
		campaign: { id: number; name: string } | null;
		leads: number;
		won: number;
		wonValue: number;
		ids: number[];
		wonIds: number[];
	};
	const campaigns = new Map<number, CampaignRow>();
	const campaignRow = (campaign: { id: number; name: string } | null) => {
		const key = campaign?.id ?? 0;
		const entry = campaigns.get(key) ?? { campaign, leads: 0, won: 0, wonValue: 0, ids: [], wonIds: [] };
		campaigns.set(key, entry);
		return entry;
	};
	for (const lead of createdLeads) {
		const entry = campaignRow(lead.campaign);
		entry.leads++;
		entry.ids.push(lead.id);
	}
	for (const lead of wonLeads) {
		const entry = campaignRow(lead.campaign);
		entry.won++;
		entry.wonIds.push(lead.id);
		entry.wonValue += Number(lead.estimatedValue ?? 0);
	}

	// Ranking de funcionalidades pedidas: quantos leads e quanta receita estimada (não fechada) dependem de cada uma
	type FeatureRow = {
		feature: string;
		leads: number;
		open: number;
		lost: number;
		won: number;
		value: number;
		ids: number[];
		openIds: number[];
		lostIds: number[];
	};
	const features = new Map<string, FeatureRow>();
	for (const lead of featureLeads) {
		for (const feature of new Set(lead.requestedFeatures)) {
			const entry = features.get(feature) ?? {
				feature,
				leads: 0,
				open: 0,
				lost: 0,
				won: 0,
				value: 0,
				ids: [],
				openIds: [],
				lostIds: [],
			};
			entry.leads++;
			entry.ids.push(lead.id);
			if (lead.status === "WON") entry.won++;
			else {
				if (lead.status === "LOST") {
					entry.lost++;
					entry.lostIds.push(lead.id);
				} else {
					entry.open++;
					entry.openIds.push(lead.id);
				}
				entry.value += Number(lead.estimatedValue ?? 0);
			}
			features.set(feature, entry);
		}
	}

	const leadsPerDay = new Map<string, number>();
	for (let i = Math.min(days, 90) - 1; i >= 0; i--) {
		leadsPerDay.set(dayKey(new Date(now.getTime() - i * DAY)), 0);
	}
	for (const lead of createdLeads) {
		const key = dayKey(lead.createdAt);
		if (leadsPerDay.has(key)) leadsPerDay.set(key, (leadsPerDay.get(key) ?? 0) + 1);
	}

	const lostReasons = new Map<string, { reason: string; count: number; ids: number[] }>();
	for (const lead of lostLeads) {
		const reason = lead.lostReason ?? "Sem motivo";
		const entry = lostReasons.get(reason) ?? { reason, count: 0, ids: [] };
		entry.count++;
		entry.ids.push(lead.id);
		lostReasons.set(reason, entry);
	}

	const team = users
		.filter((u) => !ownerId || u.id === ownerId)
		.map((user) => {
			const won = wonLeads.filter((l) => l.ownerId === user.id);
			const open = openLeads.filter((l) => l.ownerId === user.id);
			const myMeetings = meetings.filter((m) => m.assigneeId === user.id);
			const myTrials = activeTrials.filter((t) => t.lead.owner?.id === user.id);
			return {
				user,
				openLeads: open.length,
				pipelineValue: sumValue(open),
				meetings: myMeetings.length,
				activeTrials: myTrials.length,
				won: won.length,
				wonValue: sumValue(won),
				ids: {
					open: idsOf(open),
					meetings: uniqueIds(myMeetings.map((m) => m.leadId)),
					trials: myTrials.map((t) => t.lead.id),
					won: idsOf(won),
				},
			};
		})
		.sort((a, b) => b.wonValue - a.wonValue || b.won - a.won);

	// ---------- Metas do mês ----------
	const goals = readGoals(goalsSetting, monthKey(now));
	const goalRows = users
		.filter((u) => !ownerId || u.id === ownerId)
		.map((user) => {
			const goal = goals.find((g) => g.userId === user.id);
			const won = wonThisMonth.filter((l) => l.ownerId === user.id);
			return {
				user,
				targetSales: goal?.sales ?? 0,
				targetRevenue: goal?.revenue ?? 0,
				sales: won.length,
				revenue: sumValue(won),
				ids: idsOf(won),
			};
		})
		.filter((r) => r.targetSales > 0 || r.targetRevenue > 0 || r.sales > 0)
		.sort((a, b) => b.targetRevenue - a.targetRevenue || b.revenue - a.revenue);
	const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

	// ---------- Previsão e receita recorrente ----------
	const probabilities = readStageProbabilities(probabilitiesSetting);
	const forecast = weightedPipeline(
		openLeads.map((l) => ({ id: l.id, stage: l.stage, estimatedValue: Number(l.estimatedValue ?? 0) })),
		probabilities,
	);
	const activeCustomers = customers.filter((c) => c.health !== "CHURNED");
	const customersAtStart = customers.filter(
		(c) => c.wonAt && c.wonAt < since && (c.health !== "CHURNED" || (c.churnedAt && c.churnedAt >= since)),
	);
	const mrr = sumValue(activeCustomers);
	const mrrAtStart = sumValue(customersAtStart);

	// Previsão pelo mês informado pelo vendedor
	const thisMonth = monthKey(now);
	const expectedThisMonth = openLeads.filter(
		(l) => l.expectedCloseMonth && l.expectedCloseMonth.toISOString().slice(0, 7) === thisMonth,
	);
	const overdueExpected = openLeads.filter(
		(l) => l.expectedCloseMonth && l.expectedCloseMonth.toISOString().slice(0, 7) < thisMonth,
	);
	const postponed = openLeads.filter((l) => l.expectedCloseChanges >= 2);

	// ---------- Primeiro contato (leads que chegaram sozinhos) ----------
	const inbound = createdLeads.filter((l) => l.channel !== "MANUAL");
	const firstContact = {
		slaMinutes: FIRST_CONTACT_SLA_MINUTES,
		...firstContactStats(inbound, FIRST_CONTACT_SLA_MINUTES),
		rows: users
			.filter((u) => !ownerId || u.id === ownerId)
			.map((user) => ({
				user,
				...firstContactStats(
					inbound.filter((l) => l.ownerId === user.id),
					FIRST_CONTACT_SLA_MINUTES,
				),
			}))
			.filter((r) => r.total > 0)
			.sort((a, b) => (a.medianMinutes ?? Number.POSITIVE_INFINITY) - (b.medianMinutes ?? Number.POSITIVE_INFINITY)),
	};

	// ---------- Velocidade ----------
	const velocity = stageVelocity(
		movedLeads.map((l) => ({ id: l.id, createdAt: l.createdAt, stage: l.stage, events: l.stageEvents })),
		since,
	);

	// ---------- Atividade do time ----------
	const contactRows = contacts.map((a) => ({
		leadId: a.leadId,
		userId: a.type === "MEETING" ? (a.assigneeId ?? a.authorId) : (a.authorId ?? a.assigneeId),
		at: a.type === "MEETING" ? (a.completedAt ?? a.createdAt) : a.createdAt,
	}));
	const staleLeads = openLeads.filter((l) => isStale(l.stage, l.activities[0]?.createdAt ?? l.createdAt, now));
	const cadenceLeads = openLeads.filter((l) => l.cadenceStartedAt);
	const staleSet = new Set(staleLeads.map((l) => l.id));
	const stuck = bottlenecks(
		velocity,
		openLeads.map((l) => ({ id: l.id, stage: l.stage, stale: staleSet.has(l.id) })),
	);
	const origins = utmOrigins(
		createdLeads.map((l) => ({
			id: l.id,
			status: l.status,
			utmSource: l.utmSource,
			utmMedium: l.utmMedium,
			utmCampaign: l.utmCampaign,
			estimatedValue: l.estimatedValue === null ? null : Number(l.estimatedValue),
		})),
	);
	const activity = users
		.filter((u) => !ownerId || u.id === ownerId)
		.map((user) => {
			const mine = contactRows.filter((c) => c.userId === user.id);
			const week = mine.filter((c) => c.at >= weekStart);
			const cadences = cadenceLeads.filter((l) => l.ownerId === user.id);
			const stale = staleLeads.filter((l) => l.ownerId === user.id);
			return {
				user,
				contacts: week.length,
				contactsPrev: mine.length - week.length,
				leadsTouched: uniqueIds(week.map((c) => c.leadId)).length,
				cadences: cadences.length,
				stale: stale.length,
				ids: { contacts: uniqueIds(week.map((c) => c.leadId)), cadences: idsOf(cadences), stale: idsOf(stale) },
			};
		})
		.filter((r) => r.user.role === "SALES" || r.contacts > 0 || r.contactsPrev > 0 || r.cadences > 0 || r.stale > 0)
		.sort((a, b) => b.contacts - a.contacts);
	const unassignedStale = staleLeads.filter((l) => !l.ownerId);

	// ---------- Trial ----------
	const trialsNow = trials.filter((t) => t.createdAt >= since);
	const trialsPrev = trials.filter((t) => t.createdAt < since);
	const trialNow = trialStats(trialsNow);
	const trialPrev = trialStats(trialsPrev);

	// ---------- Parceiros ----------
	type PartnerRow = {
		partner: { id: number; name: string; companyName: string | null };
		referrals: number;
		won: number;
		wonValue: number;
		pendingCommission: number;
		ids: number[];
		wonIds: number[];
		pendingIds: number[];
	};
	const partners = new Map<number, PartnerRow>();
	for (const lead of referrals) {
		if (!lead.referredBy) continue;
		const entry = partners.get(lead.referredBy.id) ?? {
			partner: lead.referredBy,
			referrals: 0,
			won: 0,
			wonValue: 0,
			pendingCommission: 0,
			ids: [],
			wonIds: [],
			pendingIds: [],
		};
		if (lead.createdAt >= since) {
			entry.referrals++;
			entry.ids.push(lead.id);
		}
		if (lead.status === "WON" && lead.wonAt && lead.wonAt >= since) {
			entry.won++;
			entry.wonIds.push(lead.id);
			entry.wonValue += Number(lead.estimatedValue ?? 0);
		}
		if (lead.status === "WON" && lead.commissionStatus === "PENDING") {
			entry.pendingCommission += Number(lead.commissionAmount ?? 0);
			entry.pendingIds.push(lead.id);
		}
		partners.set(lead.referredBy.id, entry);
	}

	// ---------- Pós-venda ----------
	const healthGroups = (["HEALTHY", "ATTENTION", "AT_RISK", "CHURNED", null] as const).map((health) => {
		const rows = customers.filter((c) => c.health === health);
		return { health, count: rows.length, value: sumValue(rows), ids: idsOf(rows) };
	});
	const churned = customers.filter((c) => c.health === "CHURNED" && c.churnedAt);
	const churnedInPeriod = churned.filter((c) => c.churnedAt && c.churnedAt >= since);
	const churnedPrev = churned.filter((c) => c.churnedAt && c.churnedAt >= prevSince && c.churnedAt < since);
	const churnReasons = new Map<string, { reason: string; count: number; ids: number[] }>();
	for (const c of churnedInPeriod) {
		const reason = c.churnReason ?? "Sem motivo";
		const entry = churnReasons.get(reason) ?? { reason, count: 0, ids: [] };
		entry.count++;
		entry.ids.push(c.id);
		churnReasons.set(reason, entry);
	}

	const cycle = (rows: { createdAt: Date; wonAt: Date | null }[]) =>
		average(rows.map((l) => ((l.wonAt?.getTime() ?? 0) - l.createdAt.getTime()) / DAY));
	const closed = wonLeads.length + lostLeads.length;
	const prevClosed = prevWonLeads.length + prevLostCount;
	const startOfTomorrow = new Date(now);
	startOfTomorrow.setHours(24, 0, 0, 0);

	return ok(res, {
		period: { days, since },
		kpis: {
			newLeads: createdLeads.length,
			newLeadsPrev: prevCreatedCount,
			meetings: meetings.length,
			meetingsPrev: prevMeetingsCount,
			trialsStarted: trialNow.started,
			trialsStartedPrev: trialPrev.started,
			activeTrials: activeTrials.length,
			won: wonLeads.length,
			wonPrev: prevWonLeads.length,
			wonValue: sumValue(wonLeads),
			wonValuePrev: sumValue(prevWonLeads),
			lost: lostLeads.length,
			lostPrev: prevLostCount,
			winRate: closed ? wonLeads.length / closed : null,
			winRatePrev: prevClosed ? prevWonLeads.length / prevClosed : null,
			leadToWinRate: createdLeads.length ? wonFromCohort.length / createdLeads.length : null,
			avgCycleDays: cycle(wonLeads),
			avgCycleDaysPrev: cycle(prevWonLeads),
			openLeads: openLeads.length,
			pipelineValue: sumValue(openLeads),
			customersAtRisk: customers.filter((c) => c.health === "AT_RISK").length,
			churnedThisMonth: churned.filter((c) => c.churnedAt && c.churnedAt >= monthStart).length,
			nurturing: nurturingCount,
		},
		kpiIds: {
			newLeads: idsOf(createdLeads),
			meetings: uniqueIds(meetings.map((m) => m.leadId)),
			trialsStarted: trialNow.ids.started,
			activeTrials: activeTrials.map((t) => t.lead.id),
			won: idsOf(wonLeads),
			lost: idsOf(lostLeads),
			closed: [...idsOf(wonLeads), ...idsOf(lostLeads)],
			open: idsOf(openLeads),
		},
		goals: {
			month: monthKey(now),
			dayOfMonth: now.getDate(),
			daysInMonth,
			rows: goalRows,
		},
		forecast: {
			probabilities,
			stages: forecast.stages,
			weighted: forecast.weighted,
			expectedDeals: forecast.expectedDeals,
			mrr,
			mrrAtStart,
			arr: mrr * 12,
			customers: activeCustomers.length,
			customerIds: idsOf(activeCustomers),
			expectedThisMonth: {
				count: expectedThisMonth.length,
				value: sumValue(expectedThisMonth),
				ids: idsOf(expectedThisMonth),
			},
			overdueExpected: { count: overdueExpected.length, ids: idsOf(overdueExpected) },
			postponed: { count: postponed.length, ids: idsOf(postponed) },
		},
		firstContact,
		velocity,
		stuck,
		origins,
		activity: {
			weekStart,
			staleDays: STALE_DAYS_BY_STAGE,
			rows: activity,
			totals: {
				contacts: activity.reduce((a, r) => a + r.contacts, 0),
				contactsPrev: activity.reduce((a, r) => a + r.contactsPrev, 0),
				cadences: cadenceLeads.length,
				stale: staleLeads.length,
				unassignedStale: unassignedStale.length,
			},
			ids: { cadences: idsOf(cadenceLeads), stale: idsOf(staleLeads), unassignedStale: idsOf(unassignedStale) },
		},
		trials: {
			...trialNow,
			prev: {
				started: trialPrev.started,
				conversion: trialPrev.conversion,
				avgDaysToDecision: trialPrev.avgDaysToDecision,
			},
		},
		partners: [...partners.values()]
			.filter((p) => p.referrals > 0 || p.won > 0 || p.pendingCommission > 0)
			.sort((a, b) => b.wonValue - a.wonValue || b.referrals - a.referrals),
		postSale: {
			health: healthGroups,
			churned: churnedInPeriod.length,
			churnedPrev: churnedPrev.length,
			churnedValue: sumValue(churnedInPeriod),
			churnedIds: idsOf(churnedInPeriod),
			churnReasons: [...churnReasons.values()].sort((a, b) => b.count - a.count),
		},
		wonDeals: wonLeads.map((l) => ({
			id: l.id,
			name: l.name,
			companyName: l.companyName,
			plan: l.plan,
			billingCycle: l.billingCycle,
			value: l.estimatedValue === null ? null : Number(l.estimatedValue),
			wonAt: l.wonAt,
			closedBy: l.owner ?? l.stageEvents[0]?.user ?? null,
			cycleDays: l.wonAt ? Math.max(0, Math.round((l.wonAt.getTime() - l.createdAt.getTime()) / DAY)) : null,
		})),
		funnel: [...funnel, { stage: "WON", count: wonFromCohort.length, ids: idsOf(wonFromCohort) }],
		pipeline,
		sources,
		channels,
		arrivals,
		campaigns: [...campaigns.values()].filter((c) => c.campaign).sort((a, b) => b.leads - a.leads || b.won - a.won),
		requestedFeatures: [...features.values()].sort((a, b) => b.leads - a.leads || b.value - a.value),
		leadsPerDay: [...leadsPerDay.entries()].map(([date, count]) => ({ date, count })),
		lostReasons: [...lostReasons.values()].sort((a, b) => b.count - a.count),
		team,
		trialsEnding: activeTrials
			.filter((t) => t.endDate.getTime() - now.getTime() <= 2 * DAY)
			.map((t) => ({
				id: t.id,
				startDate: t.startDate,
				endDate: t.endDate,
				checklistDone: t.checklist.filter((c) => c.done).length,
				checklistTotal: t.checklist.length,
				lead: { ...t.lead, estimatedValue: t.lead.estimatedValue === null ? null : Number(t.lead.estimatedValue) },
			})),
		myAgenda: {
			overdue: myOpenTasks.filter((t) => t.dueAt && t.dueAt < now).length,
			today: myOpenTasks.filter((t) => t.dueAt && t.dueAt >= now && t.dueAt < startOfTomorrow).length,
		},
	});
});
