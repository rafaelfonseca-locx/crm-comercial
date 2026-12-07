import type { LeadStage, LeadStatus } from "@prisma/client";
import { z } from "zod";

// Cálculos do Início que não dependem do banco (testados em dashboard.metrics.test.ts)

export const STAGE_ORDER: LeadStage[] = ["NEW", "QUALIFICATION", "MEETING", "TRIAL", "CLOSING"];
export const DAY = 24 * 60 * 60 * 1000;

// ---------- Configurações da gestão (tabela Setting) ----------

export const STAGE_PROBABILITIES_KEY = "dashboard.stageProbabilities";
export const GOALS_KEY = "dashboard.goals";

/** Probabilidade (%) de um lead em aberto em cada etapa virar venda. Editável pela gestão. */
export const DEFAULT_STAGE_PROBABILITIES: Record<LeadStage, number> = {
	NEW: 5,
	QUALIFICATION: 10,
	MEETING: 25,
	TRIAL: 50,
	CLOSING: 75,
};

const percent = z.coerce.number().min(0, "Mínimo 0%").max(100, "Máximo 100%");
export const stageProbabilitiesSchema = z.object({
	NEW: percent,
	QUALIFICATION: percent,
	MEETING: percent,
	TRIAL: percent,
	CLOSING: percent,
});

/** Lê o valor salvo, completando com o padrão o que faltar ou estiver inválido. */
export function readStageProbabilities(value: unknown): Record<LeadStage, number> {
	const parsed = stageProbabilitiesSchema.partial().safeParse(value ?? {});
	return { ...DEFAULT_STAGE_PROBABILITIES, ...(parsed.success ? parsed.data : {}) };
}

export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido (use AAAA-MM)");

export const goalSchema = z.object({
	userId: z.string().min(1),
	sales: z.coerce.number().int().min(0).default(0),
	revenue: z.coerce.number().min(0).default(0),
});
export type Goal = z.infer<typeof goalSchema>;

export const goalsBodySchema = z.object({ month: monthSchema, goals: z.array(goalSchema).max(200) });

/** Metas salvas: `{ "2026-11": [{ userId, sales, revenue }] }`. */
export function readGoals(value: unknown, month: string): Goal[] {
	const parsed = z.record(z.array(goalSchema)).safeParse(value ?? {});
	return parsed.success ? (parsed.data[month] ?? []) : [];
}

/** Dia (AAAA-MM-DD) no fuso do processo, que é o da empresa (APP_TIMEZONE). */
export const dayKey = (date: Date) =>
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

// ---------- Utilitários ----------

export const average = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

/** Segunda-feira 00:00 da semana da data. */
export function startOfWeek(date: Date) {
	const d = new Date(date);
	d.setHours(0, 0, 0, 0);
	d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
	return d;
}

// ---------- Previsão ----------

type OpenLead = { id: number; stage: LeadStage; estimatedValue: number };

/** Pipeline ponderado: valor mensal de cada lead em aberto × probabilidade da etapa. */
export function weightedPipeline(openLeads: OpenLead[], probabilities: Record<LeadStage, number>) {
	const stages = STAGE_ORDER.map((stage) => {
		const rows = openLeads.filter((l) => l.stage === stage);
		const value = rows.reduce((a, l) => a + l.estimatedValue, 0);
		const probability = probabilities[stage] / 100;
		return {
			stage,
			probability: probabilities[stage],
			count: rows.length,
			value,
			weighted: value * probability,
			expectedDeals: rows.length * probability,
			ids: rows.map((l) => l.id),
		};
	});
	return {
		stages,
		weighted: stages.reduce((a, s) => a + s.weighted, 0),
		expectedDeals: stages.reduce((a, s) => a + s.expectedDeals, 0),
	};
}

// ---------- Velocidade ----------

export type TimelineLead = {
	id: number;
	createdAt: Date;
	stage: LeadStage;
	events: { fromStage: LeadStage | null; toStage: LeadStage; toStatus: LeadStatus; createdAt: Date }[];
};

export type StageExit = {
	leadId: number;
	stage: LeadStage;
	days: number;
	exitedAt: Date;
	outcome: "advanced" | "back" | "dropped";
};

/**
 * Passagens completas por etapa: quando o lead entrou, quando saiu e para onde foi.
 * Avançar de etapa ou ganhar conta como "advanced"; perder ou ir para nutrição, "dropped".
 */
export function stageExits(lead: TimelineLead): StageExit[] {
	const events = [...lead.events].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
	let stage: LeadStage = events[0] ? (events[0].fromStage ?? events[0].toStage) : lead.stage;
	let enteredAt = lead.createdAt;
	let open = true;
	const exits: StageExit[] = [];
	for (const e of events) {
		if (!open) {
			if (e.toStatus === "OPEN") {
				open = true;
				stage = e.toStage;
				enteredAt = e.createdAt;
			}
			continue;
		}
		if (e.toStage === stage && e.toStatus === "OPEN") continue;
		const outcome =
			e.toStatus === "WON"
				? "advanced"
				: e.toStatus !== "OPEN"
					? "dropped"
					: STAGE_ORDER.indexOf(e.toStage) > STAGE_ORDER.indexOf(stage)
						? "advanced"
						: "back";
		exits.push({
			leadId: lead.id,
			stage,
			days: Math.max(0, (e.createdAt.getTime() - enteredAt.getTime()) / DAY),
			exitedAt: e.createdAt,
			outcome,
		});
		if (e.toStatus === "OPEN") {
			stage = e.toStage;
			enteredAt = e.createdAt;
		} else open = false;
	}
	return exits;
}

/** Tempo médio em cada etapa e conversão para a etapa seguinte, nas saídas de etapa do período. */
export function stageVelocity(leads: TimelineLead[], since: Date) {
	const exits = leads.flatMap(stageExits).filter((e) => e.exitedAt >= since);
	return STAGE_ORDER.map((stage) => {
		const rows = exits.filter((e) => e.stage === stage);
		const advanced = rows.filter((e) => e.outcome === "advanced");
		const dropped = rows.filter((e) => e.outcome === "dropped");
		return {
			stage,
			exits: rows.length,
			avgDays: average(rows.map((e) => e.days)),
			advanced: advanced.length,
			dropped: dropped.length,
			conversion: rows.length ? advanced.length / rows.length : null,
			ids: [...new Set(rows.map((e) => e.leadId))],
			advancedIds: [...new Set(advanced.map((e) => e.leadId))],
			droppedIds: [...new Set(dropped.map((e) => e.leadId))],
		};
	});
}

// ---------- Trial ----------

/** Sem campo próprio de acesso, vale o item do roteiro de primeiro acesso / primeiros passos marcado como feito. */
export const trialAccessed = (checklist: { title: string; done: boolean }[]) =>
	checklist.some((item) => item.done && /acess|primeiros passos/i.test(item.title));

type TrialRow = {
	leadId: number;
	status: "ACTIVE" | "CONVERTED" | "EXPIRED" | "CANCELED";
	startDate: Date;
	endDate: Date;
	checklist: { title: string; done: boolean }[];
	lead: { wonAt: Date | null; lostAt: Date | null };
};

export function trialStats(trials: TrialRow[]) {
	const accessed = trials.filter((t) => trialAccessed(t.checklist));
	const notAccessed = trials.filter((t) => !trialAccessed(t.checklist));
	const decided = trials.filter((t) => t.status !== "ACTIVE");
	const converted = decided.filter((t) => t.status === "CONVERTED");
	const daysToDecision = decided.map((t) => {
		const decidedAt =
			t.status === "CONVERTED"
				? (t.lead.wonAt ?? t.endDate)
				: t.status === "CANCELED"
					? (t.lead.lostAt ?? t.endDate)
					: t.endDate;
		return Math.max(0, (decidedAt.getTime() - t.startDate.getTime()) / DAY);
	});
	const ids = (rows: TrialRow[]) => rows.map((t) => t.leadId);
	return {
		started: trials.length,
		accessed: accessed.length,
		notAccessed: notAccessed.length,
		active: trials.length - decided.length,
		decided: decided.length,
		converted: converted.length,
		conversion: decided.length ? converted.length / decided.length : null,
		avgDaysToDecision: average(daysToDecision),
		ids: {
			started: ids(trials),
			accessed: ids(accessed),
			notAccessed: ids(notAccessed),
			decided: ids(decided),
			converted: ids(converted),
		},
	};
}

// ---------- Leads parados e primeiro contato ----------

/**
 * Dias sem nenhum toque (nota, ligação, e-mail, WhatsApp ou reunião) a partir dos quais o lead
 * conta como parado, por etapa. Lead novo e trial pedem resposta rápida; reunião e venda toleram mais.
 */
export const STALE_DAYS_BY_STAGE: Record<string, number> = {
	NEW: 2,
	QUALIFICATION: 5,
	MEETING: 7,
	TRIAL: 3,
	CLOSING: 7,
};

export function isStale(stage: string, lastTouchAt: Date, now: Date) {
	const days = STALE_DAYS_BY_STAGE[stage] ?? 7;
	return now.getTime() - lastTouchAt.getTime() >= days * 24 * 60 * 60 * 1000;
}

const median = (values: number[]) => {
	if (values.length === 0) return null;
	const sorted = [...values].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/**
 * Tempo até o primeiro contato dos leads que chegaram sozinhos (site, WhatsApp, demonstração):
 * mediana em minutos, quantos dentro do prazo e quantos ainda sem contato.
 */
export function firstContactStats(
	leads: { id: number; createdAt: Date; firstContactAt: Date | null }[],
	slaMinutes: number,
) {
	const minutes = leads
		.filter((l): l is typeof l & { firstContactAt: Date } => Boolean(l.firstContactAt))
		.map((l) => Math.max(0, (l.firstContactAt.getTime() - l.createdAt.getTime()) / 60000));
	const pending = leads.filter((l) => !l.firstContactAt);
	const withinSla = minutes.filter((m) => m <= slaMinutes).length;
	return {
		total: leads.length,
		contacted: minutes.length,
		medianMinutes: median(minutes),
		withinSla,
		withinSlaRate: leads.length ? withinSla / leads.length : null,
		pending: pending.length,
		pendingIds: pending.map((l) => l.id),
	};
}

// ---------- Onde o lead trava ----------

export type BottleneckRow = {
	stage: LeadStage;
	exits: number;
	conversion: number | null;
	dropRate: number | null;
	avgDays: number | null;
	openNow: number;
	staleNow: number;
	openIds: number[];
	staleIds: number[];
};

/**
 * Por etapa: taxa de passagem e tempo médio (saídas do período) e quantos estão abertos e parados agora.
 * Destaca a etapa que mais perde leads e a mais lenta (só com pelo menos 3 saídas, para não alarmar à toa).
 */
export function bottlenecks(
	velocity: { stage: LeadStage; exits: number; dropped: number; conversion: number | null; avgDays: number | null }[],
	open: { id: number; stage: LeadStage; stale: boolean }[],
	minExits = 3,
) {
	const rows: BottleneckRow[] = STAGE_ORDER.map((stage) => {
		const v = velocity.find((x) => x.stage === stage);
		const here = open.filter((l) => l.stage === stage);
		const stale = here.filter((l) => l.stale);
		return {
			stage,
			exits: v?.exits ?? 0,
			conversion: v?.conversion ?? null,
			dropRate: v?.exits ? v.dropped / v.exits : null,
			avgDays: v?.avgDays ?? null,
			openNow: here.length,
			staleNow: stale.length,
			openIds: here.map((l) => l.id),
			staleIds: stale.map((l) => l.id),
		};
	});
	const eligible = rows.filter((r) => r.exits >= minExits);
	const pick = (value: (r: BottleneckRow) => number | null) =>
		eligible.reduce<BottleneckRow | null>((best, r) => {
			const v = value(r);
			if (v === null || v <= 0) return best;
			return !best || v > (value(best) ?? 0) ? r : best;
		}, null)?.stage ?? null;
	return { rows, biggestLoss: pick((r) => r.dropRate), slowest: pick((r) => r.avgDays) };
}

// ---------- Origem por campanha (UTM) ----------

/** Leads do período por origem / mídia / campanha (UTMs do primeiro toque), com vendas e valor ganho. */
export function utmOrigins(
	leads: {
		id: number;
		status: string;
		utmSource: string | null;
		utmMedium: string | null;
		utmCampaign: string | null;
		estimatedValue: number | null;
	}[],
) {
	const map = new Map<
		string,
		{
			source: string | null;
			medium: string | null;
			campaign: string | null;
			leads: number;
			won: number;
			wonValue: number;
			ids: number[];
			wonIds: number[];
		}
	>();
	for (const l of leads) {
		if (!l.utmSource && !l.utmMedium && !l.utmCampaign) continue;
		const key = [l.utmSource, l.utmMedium, l.utmCampaign].map((v) => (v ?? "").toLowerCase()).join("|");
		let row = map.get(key);
		if (!row) {
			row = {
				source: l.utmSource,
				medium: l.utmMedium,
				campaign: l.utmCampaign,
				leads: 0,
				won: 0,
				wonValue: 0,
				ids: [],
				wonIds: [],
			};
			map.set(key, row);
		}
		row.leads++;
		row.ids.push(l.id);
		if (l.status === "WON") {
			row.won++;
			row.wonValue += l.estimatedValue ?? 0;
			row.wonIds.push(l.id);
		}
	}
	return [...map.values()].sort((a, b) => b.won - a.won || b.leads - a.leads);
}
