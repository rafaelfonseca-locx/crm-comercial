import type { LeadStage, Prisma } from "@prisma/client";
import { z } from "zod";
import type { AuthUser } from "../../lib/auth.js";
import { prisma } from "../../lib/prisma.js";
import { isManager } from "../../middlewares/auth.js";
import { STAGE_PROBABILITIES_KEY, readStageProbabilities } from "../dashboard/dashboard.metrics.js";
import { STAGE_LABELS } from "../leads/leads.service.js";

/**
 * Construtor de visões do RE Patrimonial (mesmo desenho do CRM comercial). As medidas são uma lista fechada
 * calculada aqui, para que "valor ganho" seja o mesmo número em todas as visões. Vendedor só vê os próprios leads.
 * Parceiros ficam de fora (não são venda).
 */

export const SUBJECTS = ["leads", "meetings", "tasks"] as const;
export const MEASURES = [
	"count",
	"amount",
	"weighted",
	"wonAmount",
	"avgTicket",
	"avgDays",
	"cycleDays",
	"stageDays",
	"conversion",
] as const;
export const GROUPS = [
	"none",
	"owner",
	"stage",
	"status",
	"temperature",
	"segment",
	"source",
	"channel",
	"howArrived",
	"campaign",
	"utmSource",
	"utmCampaign",
	"plan",
	"month",
	"quarter",
	"lostReason",
	"meetingState",
	"taskState",
] as const;
export const CHARTS = [
	"number",
	"bars",
	"hbars",
	"stacked",
	"line",
	"area",
	"pie",
	"donut",
	"funnel",
	"heatmap",
	"table",
] as const;

export const viewConfigSchema = z.object({
	subject: z.enum(SUBJECTS),
	measure: z.enum(MEASURES).default("count"),
	groupBy: z.enum(GROUPS).default("none"),
	/** Segunda dimensão (opcional): cada grupo é quebrado por ela (barras empilhadas, mapa de calor). */
	breakdownBy: z.enum(GROUPS).default("none"),
	chart: z.enum(CHARTS).default("bars"),
	dateField: z.enum(["createdAt", "wonAt", "lostAt", "expectedCloseMonth"]).default("createdAt"),
	period: z
		.object({
			from: z.string().optional(),
			to: z.string().optional(),
			lastDays: z.number().int().min(1).max(3650).optional(),
		})
		.default({}),
	filters: z
		.object({
			ownerIds: z.array(z.string()).optional(),
			statuses: z.array(z.string()).optional(),
			campaignIds: z.array(z.number().int()).optional(),
		})
		.default({}),
});
export type ViewConfig = z.infer<typeof viewConfigSchema>;

/** Medidas e agrupamentos que cada assunto aceita (o front usa para montar os seletores). */
export const SUBJECT_OPTIONS: Record<(typeof SUBJECTS)[number], { measures: string[]; groups: string[] }> = {
	leads: {
		measures: [...MEASURES],
		groups: [
			"none",
			"owner",
			"stage",
			"status",
			"temperature",
			"segment",
			"source",
			"channel",
			"howArrived",
			"campaign",
			"utmSource",
			"utmCampaign",
			"plan",
			"month",
			"quarter",
			"lostReason",
		],
	},
	meetings: { measures: ["count"], groups: ["none", "owner", "meetingState", "month", "quarter", "stage"] },
	tasks: { measures: ["count"], groups: ["none", "owner", "taskState", "month", "quarter", "stage"] },
};

type Dimension = ViewConfig["groupBy"];
type Entry = { key: string; label: string };

export type Row = {
	id: number | string;
	label: string;
	link: string;
	keys: Partial<Record<Dimension, Entry>>;
	amount?: number;
	weighted?: number;
	days?: number | null;
	/** Dias até ganhar (só ganhos). */
	cycleDays?: number | null;
	/** Dias na etapa atual (só em aberto): mostra onde o lead trava. */
	stageDays?: number | null;
	outcome?: "WON" | "LOST" | null;
};

export type Group = {
	key: string;
	label: string;
	value: number;
	count: number;
	series?: Record<string, { value: number; count: number }>;
};

const keyOf = (row: Row, dim: Dimension): Entry =>
	dim === "none" ? { key: "all", label: "Total" } : (row.keys[dim] ?? { key: "none", label: "Não informado" });

const avg = (values: (number | null | undefined)[]) => {
	const list = values.filter((d): d is number => typeof d === "number");
	return list.length ? Math.round((list.reduce((a, d) => a + d, 0) / list.length) * 10) / 10 : 0;
};

export function measureOf(rows: Row[], measure: ViewConfig["measure"]) {
	switch (measure) {
		case "amount":
			return rows.reduce((a, r) => a + (r.amount ?? 0), 0);
		case "weighted":
			return rows.reduce((a, r) => a + (r.weighted ?? 0), 0);
		case "wonAmount":
			return rows.filter((r) => r.outcome === "WON").reduce((a, r) => a + (r.amount ?? 0), 0);
		case "avgTicket":
			return rows.length ? Math.round(rows.reduce((a, r) => a + (r.amount ?? 0), 0) / rows.length) : 0;
		case "avgDays":
			return avg(rows.map((r) => r.days));
		case "cycleDays":
			return avg(rows.map((r) => r.cycleDays));
		case "stageDays":
			return avg(rows.map((r) => r.stageDays));
		case "conversion": {
			const won = rows.filter((r) => r.outcome === "WON").length;
			const closed = rows.filter((r) => r.outcome === "WON" || r.outcome === "LOST").length;
			return closed ? Math.round((won / closed) * 1000) / 10 : 0;
		}
		default:
			return rows.length;
	}
}

/** Junta as linhas por grupo e calcula a medida. Função pura, testada. */
export function aggregate(
	rows: Row[],
	groupBy: Dimension,
	measure: ViewConfig["measure"],
	breakdownBy: Dimension = "none",
): Group[] {
	const groups = new Map<string, { label: string; rows: Row[] }>();
	for (const row of rows) {
		const k = keyOf(row, groupBy);
		const g = groups.get(k.key) ?? { label: k.label, rows: [] };
		g.rows.push(row);
		groups.set(k.key, g);
	}
	return [...groups.entries()].map(([key, g]) => {
		const group: Group = { key, label: g.label, count: g.rows.length, value: measureOf(g.rows, measure) };
		if (breakdownBy !== "none") {
			const bySeries = new Map<string, Row[]>();
			for (const row of g.rows) {
				const s = keyOf(row, breakdownBy).key;
				bySeries.set(s, [...(bySeries.get(s) ?? []), row]);
			}
			group.series = Object.fromEntries(
				[...bySeries.entries()].map(([s, list]) => [s, { value: measureOf(list, measure), count: list.length }]),
			);
		}
		return group;
	});
}

const STAGE_SORT = ["NEW", "QUALIFICATION", "MEETING", "TRIAL", "CLOSING"];
const STATUS_SORT = ["OPEN", "NURTURING", "WON", "LOST"];
const TEMPERATURE_SORT = ["COLD", "WARM", "HOT"];

/** Ordem natural: tempo e etapas em sequência; "Não informado" por último; o resto do maior para o menor. */
export function sortGroups<T extends { key: string }>(list: T[], dim: Dimension, sizeOf: (item: T) => number) {
	const fixed: Partial<Record<Dimension, string[]>> = {
		stage: STAGE_SORT,
		status: STATUS_SORT,
		temperature: TEMPERATURE_SORT,
	};
	const order = fixed[dim];
	return [...list].sort((a, b) => {
		if (a.key === "none" || b.key === "none") return a.key === "none" ? 1 : -1;
		if (dim === "month" || dim === "quarter") return a.key.localeCompare(b.key);
		if (order) return order.indexOf(a.key) - order.indexOf(b.key);
		return sizeOf(b) - sizeOf(a);
	});
}

/** Séries da segunda dimensão, na ordem natural. */
export function seriesOf(rows: Row[], breakdownBy: Dimension, measure: ViewConfig["measure"]) {
	if (breakdownBy === "none") return [];
	const map = new Map<string, Entry & { rows: Row[] }>();
	for (const row of rows) {
		const k = keyOf(row, breakdownBy);
		const s = map.get(k.key) ?? { ...k, rows: [] };
		s.rows.push(row);
		map.set(k.key, s);
	}
	const list = [...map.values()].map((s) => ({ key: s.key, label: s.label, total: measureOf(s.rows, measure) }));
	return sortGroups(list, breakdownBy, (s) => s.total).map(({ key, label }) => ({ key, label }));
}

const DAY = 24 * 60 * 60 * 1000;
const daysBetween = (a: Date, b: Date) => Math.max(0, Math.round((b.getTime() - a.getTime()) / DAY));
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** "2026-06" → { key: "2026-06", label: "jun/26" } */
const monthEntry = (key: string): Entry => ({
	key,
	label: `${MONTHS[Number(key.slice(5, 7)) - 1]}/${key.slice(2, 4)}`,
});
/** Mês no fuso do processo (APP_TIMEZONE); datas sem hora (mês previsto) pelo UTC. */
export const monthKey = (date: Date | null | undefined, dateOnly = false) => {
	if (!date) return undefined;
	const key = dateOnly
		? date.toISOString().slice(0, 7)
		: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
	return monthEntry(key);
};
export const quarterOf = (month?: Entry) => {
	if (!month) return undefined;
	const [y, m] = month.key.split("-").map(Number);
	return { key: `${y}-T${Math.ceil(m / 3)}`, label: `${Math.ceil(m / 3)}º tri ${y}` };
};

const STATUS_LABELS: Record<string, string> = {
	OPEN: "Em aberto",
	NURTURING: "Em nutrição",
	WON: "Ganho",
	LOST: "Perdido",
};
const TEMPERATURE_LABELS: Record<string, string> = { COLD: "Frio", WARM: "Morno", HOT: "Quente" };
const CHANNEL_LABELS: Record<string, string> = {
	DEMO: "Demonstração",
	WHATSAPP: "WhatsApp",
	SITE: "Formulário do site",
	MANUAL: "Manual",
};
const ARRIVAL_LABELS: Record<string, string> = {
	SITE_GOOGLE: "Site/Google",
	INSTAGRAM: "Instagram",
	WORKSHOP: "Workshop",
	PARTNER_REFERRAL: "Indicação de parceiro",
	INTERNAL_REFERRAL: "Indicação interna",
	EVENT: "Evento",
	AI_CHAT: "ChatGPT/IA",
	COLD_BASE: "Base fria",
	OTHER: "Outro",
};
const text = (value: string | null | undefined): Entry | undefined =>
	value?.trim() ? { key: value.trim().toLowerCase(), label: value.trim() } : undefined;

function periodRange(config: ViewConfig) {
	const { from, to, lastDays } = config.period;
	if (lastDays) return { gte: new Date(Date.now() - lastDays * DAY) };
	if (!from && !to) return undefined;
	return { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(`${to}T23:59:59Z`) } : {}) };
}

export async function loadRows(config: ViewConfig, user: AuthUser): Promise<Row[]> {
	const owners = isManager(user) ? config.filters.ownerIds : [user.id];
	const range = periodRange(config);
	const leadFilter: Prisma.LeadWhereInput = {
		kind: "PROSPECT",
		...(owners?.length ? { ownerId: { in: owners } } : {}),
		...(config.filters.campaignIds?.length ? { campaignId: { in: config.filters.campaignIds } } : {}),
	};

	if (config.subject === "leads") {
		const probabilities = readStageProbabilities(
			(await prisma.setting.findUnique({ where: { key: STAGE_PROBABILITIES_KEY } }))?.value ?? null,
		);
		const leads = await prisma.lead.findMany({
			where: {
				...leadFilter,
				...(config.filters.statuses?.length ? { status: { in: config.filters.statuses as never } } : {}),
				...(range ? { [config.dateField]: range } : {}),
			},
			select: {
				id: true,
				name: true,
				companyName: true,
				stage: true,
				status: true,
				estimatedValue: true,
				temperature: true,
				segment: true,
				source: true,
				channel: true,
				howArrived: true,
				plan: true,
				utmSource: true,
				utmCampaign: true,
				lostReason: true,
				createdAt: true,
				wonAt: true,
				lostAt: true,
				expectedCloseMonth: true,
				stageChangedAt: true,
				campaign: { select: { id: true, name: true } },
				owner: { select: { id: true, name: true } },
			},
		});
		const now = new Date();
		return leads.map((l) => {
			const amount = Number(l.estimatedValue ?? 0);
			const month = monthKey(l[config.dateField], config.dateField === "expectedCloseMonth");
			const closedAt = l.wonAt ?? l.lostAt;
			return {
				id: l.id,
				label: l.companyName ? `${l.companyName} · ${l.name}` : l.name,
				link: `/leads/${l.id}`,
				amount,
				weighted: l.status === "OPEN" ? (amount * (probabilities[l.stage as LeadStage] ?? 0)) / 100 : 0,
				days: daysBetween(l.createdAt, closedAt ?? now),
				cycleDays: l.status === "WON" ? daysBetween(l.createdAt, l.wonAt ?? now) : null,
				stageDays: l.status === "OPEN" ? daysBetween(l.stageChangedAt, now) : null,
				outcome: l.status === "WON" || l.status === "LOST" ? l.status : null,
				keys: {
					owner: l.owner ? { key: l.owner.id, label: l.owner.name } : undefined,
					stage: { key: l.stage, label: STAGE_LABELS[l.stage] },
					status: { key: l.status, label: STATUS_LABELS[l.status] ?? l.status },
					temperature: l.temperature ? { key: l.temperature, label: TEMPERATURE_LABELS[l.temperature] } : undefined,
					segment: text(l.segment),
					source: text(l.source),
					channel: { key: l.channel, label: CHANNEL_LABELS[l.channel] ?? l.channel },
					howArrived: l.howArrived ? { key: l.howArrived, label: ARRIVAL_LABELS[l.howArrived] } : undefined,
					campaign: l.campaign ? { key: String(l.campaign.id), label: l.campaign.name } : undefined,
					utmSource: text(l.utmSource),
					utmCampaign: text(l.utmCampaign),
					plan: text(l.plan),
					month,
					quarter: quarterOf(month),
					lostReason: l.status === "LOST" ? text(l.lostReason) : undefined,
				},
			};
		});
	}

	const now = new Date();
	const activities = await prisma.activity.findMany({
		where: {
			...(config.subject === "meetings"
				? { type: "MEETING" }
				: { type: { in: ["TASK", "CALL", "EMAIL", "WHATSAPP"] }, dueAt: { not: null } }),
			...(owners?.length ? { assigneeId: { in: owners } } : {}),
			...(range ? { dueAt: range } : {}),
			lead: { archivedAt: null, kind: "PROSPECT" },
		},
		select: {
			id: true,
			title: true,
			dueAt: true,
			completedAt: true,
			assignee: { select: { id: true, name: true } },
			lead: { select: { id: true, name: true, companyName: true, stage: true } },
		},
	});
	return activities.map((a) => {
		const month = monthKey(a.dueAt ?? undefined);
		const state = a.completedAt
			? { key: "done", label: config.subject === "meetings" ? "Realizada" : "Feita" }
			: a.dueAt && a.dueAt < now
				? { key: "overdue", label: config.subject === "meetings" ? "Sem registro" : "Atrasada" }
				: { key: "pending", label: config.subject === "meetings" ? "Agendada" : "Pendente" };
		return {
			id: a.id,
			label: `${a.title ?? "Atividade"} · ${a.lead.companyName ?? a.lead.name}`,
			link: `/leads/${a.lead.id}`,
			keys: {
				owner: a.assignee ? { key: a.assignee.id, label: a.assignee.name } : undefined,
				month,
				quarter: quarterOf(month),
				stage: { key: a.lead.stage, label: STAGE_LABELS[a.lead.stage] },
				meetingState: state,
				taskState: state,
			},
		};
	});
}

export async function runView(
	config: ViewConfig,
	user: AuthUser,
	drillKey?: string,
	drillSeries?: string,
	drillLimit = 500,
) {
	const rows = await loadRows(config, user);
	const groups = sortGroups(
		aggregate(rows, config.groupBy, config.measure, config.breakdownBy),
		config.groupBy,
		(g) => g.value,
	);
	const total = measureOf(rows, config.measure);
	const drill =
		drillKey === undefined
			? undefined
			: rows
					.filter((r) => {
						if (drillKey !== "all" && keyOf(r, config.groupBy).key !== drillKey) return false;
						return drillSeries === undefined || keyOf(r, config.breakdownBy).key === drillSeries;
					})
					.slice(0, drillLimit)
					.map((r) => ({
						id: r.id,
						label: r.label,
						link: r.link,
						amount: r.amount ?? null,
						group: keyOf(r, config.groupBy).label,
						series: config.breakdownBy === "none" ? undefined : keyOf(r, config.breakdownBy).label,
					}));
	return { groups, series: seriesOf(rows, config.breakdownBy, config.measure), total, count: rows.length, drill };
}
