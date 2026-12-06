import { z } from "zod";
import type { AuthUser } from "../../lib/auth.js";
import type { DealStage, Prisma } from "../../lib/db.js";
import { prisma } from "../../lib/prisma.js";
import { localMonthKey } from "../../lib/time.js";
import { isManager } from "../../middlewares/auth.js";
import { CONTRACT_STAGE_LABELS } from "../contracts/contracts.rules.js";
import { DECLINE_LABELS } from "../deals/deals.service.js";
import { STAGE_LABELS } from "../deals/stage-rules.js";
import { getStageProbabilities } from "../goals/goals.routes.js";

/**
 * Construtor de visões (T37). As medidas são uma lista fechada calculada aqui no servidor,
 * para que "valor vendido" seja o mesmo número em todas as visões. Vendedor só vê os próprios registros.
 */

export const SUBJECTS = ["deals", "meetings", "tasks", "contracts", "companies"] as const;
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
	"service",
	"line",
	"owner",
	"stage",
	"status",
	"temperature",
	"segment",
	"source",
	"month",
	"quarter",
	"declineReason",
	"customerType",
	"franchisee",
	"contractStage",
	"meetingKind",
	"meetingChannel",
	"health",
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
	dateField: z.enum(["createdAt", "wonAt", "closedAt", "expectedMonth"]).default("createdAt"),
	period: z
		.object({
			from: z.string().optional(),
			to: z.string().optional(),
			lastDays: z.number().int().min(1).max(3650).optional(),
		})
		.default({}),
	filters: z
		.object({
			serviceIds: z.array(z.number().int()).optional(),
			lines: z.array(z.string()).optional(),
			ownerIds: z.array(z.string()).optional(),
			statuses: z.array(z.string()).optional(),
			customerType: z.enum(["NEW", "RETURNING"]).optional(),
			franchisee: z.boolean().optional(),
		})
		.default({}),
});
export type ViewConfig = z.infer<typeof viewConfigSchema>;

/** Medidas e agrupamentos que cada assunto aceita (o front usa para montar os seletores). */
export const SUBJECT_OPTIONS: Record<(typeof SUBJECTS)[number], { measures: string[]; groups: string[] }> = {
	deals: {
		measures: [
			"count",
			"amount",
			"weighted",
			"wonAmount",
			"avgTicket",
			"avgDays",
			"cycleDays",
			"stageDays",
			"conversion",
		],
		groups: [
			"none",
			"service",
			"line",
			"owner",
			"stage",
			"status",
			"temperature",
			"segment",
			"source",
			"month",
			"quarter",
			"declineReason",
			"customerType",
			"franchisee",
		],
	},
	meetings: {
		measures: ["count"],
		groups: ["none", "owner", "meetingKind", "meetingChannel", "month", "quarter", "service", "line"],
	},
	tasks: { measures: ["count"], groups: ["none", "owner", "taskState", "month", "quarter", "service", "line"] },
	contracts: {
		measures: ["count", "avgDays"],
		groups: ["none", "contractStage", "owner", "month", "quarter", "segment"],
	},
	companies: { measures: ["count"], groups: ["none", "segment", "owner", "health", "franchisee", "month", "quarter"] },
};

export type Row = {
	id: number | string;
	label: string;
	link: string;
	keys: Partial<Record<(typeof GROUPS)[number], { key: string; label: string }>>;
	amount?: number;
	weighted?: number;
	days?: number | null;
	/** Dias até ganhar (só ganhos). */
	cycleDays?: number | null;
	/** Dias na etapa atual (só em andamento): mostra onde o negócio trava. */
	stageDays?: number | null;
	outcome?: "WON" | "DECLINED" | null;
};

export type Group = {
	key: string;
	label: string;
	value: number;
	count: number;
	/** Valor por série quando há segunda dimensão (chave da série → valor e registros). */
	series?: Record<string, { value: number; count: number }>;
};

type Dimension = ViewConfig["groupBy"];
const keyOf = (row: Row, dim: Dimension) =>
	dim === "none" ? { key: "all", label: "Total" } : (row.keys[dim] ?? { key: "none", label: "Não informado" });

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

/** Séries da segunda dimensão, na ordem natural (etapas e meses em ordem; o resto pelo total). */
export function seriesOf(rows: Row[], breakdownBy: Dimension, measure: ViewConfig["measure"]) {
	if (breakdownBy === "none") return [];
	const map = new Map<string, { key: string; label: string; rows: Row[] }>();
	for (const row of rows) {
		const k = keyOf(row, breakdownBy);
		const s = map.get(k.key) ?? { ...k, rows: [] };
		s.rows.push(row);
		map.set(k.key, s);
	}
	const list = [...map.values()].map((s) => ({ key: s.key, label: s.label, total: measureOf(s.rows, measure) }));
	return sortGroups(list, breakdownBy, (s) => s.total).map(({ key, label }) => ({ key, label }));
}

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
			const closed = rows.filter((r) => r.outcome === "WON" || r.outcome === "DECLINED").length;
			return closed ? Math.round((won / closed) * 1000) / 10 : 0;
		}
		default:
			return rows.length;
	}
}

const DAY = 24 * 60 * 60 * 1000;
const quarterOf = (month?: { key: string }) => {
	if (!month) return undefined;
	const [y, m] = month.key.split("-").map(Number);
	const key = `${y}-T${Math.ceil(m / 3)}`;
	return { key, label: `${Math.ceil(m / 3)}º tri ${y}` };
};
const daysBetween = (a: Date, b: Date) => Math.max(0, Math.round((b.getTime() - a.getTime()) / DAY));
const STATUS_LABELS: Record<string, string> = {
	OPEN: "Em andamento",
	STAND_BY: "Stand by",
	WON: "Ganho",
	DECLINED: "Declinado",
};
const TEMPERATURE_LABELS: Record<string, string> = { COLD: "Frio", WARM: "Morno", HOT: "Quente" };
const HEALTH_LABELS: Record<string, string> = {
	HEALTHY: "Saudável",
	ADEQUATE_USE: "Uso adequado",
	ATTENTION: "Atenção",
	AT_RISK: "Em risco",
	CANCELED: "Cancelado",
};
const KIND_LABELS: Record<string, string> = {
	PRESENTATION: "Apresentação",
	ALIGNMENT: "Alinhamento",
	NEGOTIATION: "Negociação",
	KICKOFF: "Kickoff",
	FOLLOW_UP: "Acompanhamento",
	OTHER: "Outra",
};

function periodRange(config: ViewConfig) {
	const { from, to, lastDays } = config.period;
	if (lastDays) return { gte: new Date(Date.now() - lastDays * DAY) };
	if (!from && !to) return undefined;
	return { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(`${to}T23:59:59Z`) } : {}) };
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** "2026-06" → { key: "2026-06", label: "jun/26" } (a chave ordena; o rótulo é o que aparece no gráfico). */
const monthEntry = (key: string) => ({ key, label: `${MONTHS[Number(key.slice(5, 7)) - 1]}/${key.slice(2, 4)}` });
const monthKey = (date: Date | null | undefined, dateOnly = false) =>
	date ? monthEntry(dateOnly ? date.toISOString().slice(0, 7) : localMonthKey(date)) : undefined;

export async function loadRows(config: ViewConfig, user: AuthUser): Promise<Row[]> {
	const mineOnly = !isManager(user);
	const owners = mineOnly ? [user.id] : config.filters.ownerIds;
	const range = periodRange(config);
	const serviceWhere: Prisma.ServiceWhereInput = {
		...(config.filters.serviceIds?.length ? { id: { in: config.filters.serviceIds } } : {}),
		...(config.filters.lines?.length ? { line: { in: config.filters.lines } } : {}),
	};
	const dealFilter: Prisma.DealWhereInput = {
		...(owners?.length ? { ownerId: { in: owners } } : {}),
		...(Object.keys(serviceWhere).length ? { service: serviceWhere } : {}),
		...(config.filters.customerType ? { customerType: config.filters.customerType } : {}),
		...(config.filters.franchisee !== undefined ? { company: { isFranchisee: config.filters.franchisee } } : {}),
	};

	if (config.subject === "deals") {
		const probabilities = await getStageProbabilities();
		const deals = await prisma.deal.findMany({
			where: {
				...dealFilter,
				...(config.filters.statuses?.length ? { status: { in: config.filters.statuses as never } } : {}),
				...(range ? { [config.dateField]: range } : {}),
			},
			select: {
				id: true,
				stage: true,
				status: true,
				amount: true,
				temperature: true,
				customerType: true,
				source: true,
				createdAt: true,
				wonAt: true,
				closedAt: true,
				expectedMonth: true,
				stageChangedAt: true,
				declineReason: true,
				company: { select: { name: true, segment: true, isFranchisee: true } },
				service: { select: { id: true, name: true, line: true } },
				owner: { select: { id: true, name: true } },
			},
		});
		const now = new Date();
		return deals.map((d) => {
			const amount = Number(d.amount);
			const dateValue = d[config.dateField];
			const month = monthKey(dateValue, config.dateField === "expectedMonth");
			return {
				id: d.id,
				label: `${d.company.name} · ${d.service.name}`,
				link: `/negocios/${d.id}`,
				amount,
				weighted: d.status === "OPEN" ? (amount * probabilities[d.stage as DealStage]) / 100 : 0,
				days: daysBetween(d.createdAt, d.closedAt ?? now),
				cycleDays: d.status === "WON" ? daysBetween(d.createdAt, d.wonAt ?? d.closedAt ?? now) : null,
				stageDays: d.status === "OPEN" ? daysBetween(d.stageChangedAt, now) : null,
				outcome: d.status === "WON" || d.status === "DECLINED" ? d.status : null,
				keys: {
					service: { key: String(d.service.id), label: d.service.name },
					line: { key: d.service.line, label: d.service.line },
					owner: d.owner ? { key: d.owner.id, label: d.owner.name } : undefined,
					stage: { key: d.stage, label: STAGE_LABELS[d.stage] },
					status: { key: d.status, label: STATUS_LABELS[d.status] },
					temperature: d.temperature ? { key: d.temperature, label: TEMPERATURE_LABELS[d.temperature] } : undefined,
					segment: d.company.segment ? { key: d.company.segment, label: d.company.segment } : undefined,
					source: d.source ? { key: d.source, label: d.source } : undefined,
					month,
					quarter: quarterOf(month),
					declineReason: d.declineReason ? { key: d.declineReason, label: DECLINE_LABELS[d.declineReason] } : undefined,
					customerType: { key: d.customerType, label: d.customerType === "NEW" ? "Novo" : "Retomada" },
					franchisee: {
						key: String(d.company.isFranchisee),
						label: d.company.isFranchisee ? "Franqueado" : "Não franqueado",
					},
				},
			};
		});
	}

	if (config.subject === "meetings" || config.subject === "tasks") {
		const now = new Date();
		const activities = await prisma.activity.findMany({
			where: {
				...(config.subject === "meetings"
					? { type: "MEETING" }
					: { type: { in: ["TASK", "FOLLOW_UP", "CALL", "EMAIL", "WHATSAPP"] }, dueAt: { not: null } }),
				...(owners?.length ? { assigneeId: { in: owners } } : {}),
				...(range ? { dueAt: range } : {}),
				deal: { archivedAt: null, ...(Object.keys(serviceWhere).length ? { service: serviceWhere } : {}) },
			},
			select: {
				id: true,
				title: true,
				dueAt: true,
				completedAt: true,
				meetingKind: true,
				meetingChannel: true,
				assignee: { select: { id: true, name: true } },
				deal: {
					select: {
						id: true,
						company: { select: { name: true } },
						service: { select: { id: true, name: true, line: true } },
					},
				},
			},
		});
		return activities.map((a) => ({
			id: a.id,
			label: `${a.title ?? "Atividade"} · ${a.deal.company.name}`,
			link: `/negocios/${a.deal.id}`,
			keys: {
				owner: a.assignee ? { key: a.assignee.id, label: a.assignee.name } : undefined,
				meetingKind: a.meetingKind ? { key: a.meetingKind, label: KIND_LABELS[a.meetingKind] } : undefined,
				meetingChannel: a.meetingChannel
					? { key: a.meetingChannel, label: a.meetingChannel === "ONLINE" ? "Online" : "Presencial" }
					: undefined,
				month: monthKey(a.dueAt),
				quarter: quarterOf(monthKey(a.dueAt)),
				service: { key: String(a.deal.service.id), label: a.deal.service.name },
				line: { key: a.deal.service.line, label: a.deal.service.line },
				taskState: a.completedAt
					? { key: "done", label: "Feita" }
					: a.dueAt && a.dueAt < now
						? { key: "overdue", label: "Atrasada" }
						: { key: "pending", label: "Pendente" },
			},
		}));
	}

	if (config.subject === "contracts") {
		const contracts = await prisma.contract.findMany({
			where: { ...(owners?.length ? { ownerId: { in: owners } } : {}), ...(range ? { createdAt: range } : {}) },
			select: {
				id: true,
				stage: true,
				stageChangedAt: true,
				createdAt: true,
				company: { select: { name: true, segment: true } },
				owner: { select: { id: true, name: true } },
			},
		});
		return contracts.map((c) => ({
			id: c.id,
			label: c.company.name,
			link: `/contratos?id=${c.id}`,
			days: ["SIGNED", "DECLINED"].includes(c.stage) ? null : daysBetween(c.stageChangedAt, new Date()),
			keys: {
				contractStage: { key: c.stage, label: CONTRACT_STAGE_LABELS[c.stage] },
				owner: c.owner ? { key: c.owner.id, label: c.owner.name } : undefined,
				month: monthKey(c.createdAt),
				quarter: quarterOf(monthKey(c.createdAt)),
				segment: c.company.segment ? { key: c.company.segment, label: c.company.segment } : undefined,
			},
		}));
	}

	const companies = await prisma.company.findMany({
		where: {
			...(owners?.length ? { ownerId: { in: owners } } : {}),
			...(range ? { createdAt: range } : {}),
			...(config.filters.franchisee !== undefined ? { isFranchisee: config.filters.franchisee } : {}),
		},
		select: {
			id: true,
			name: true,
			segment: true,
			isFranchisee: true,
			health: true,
			createdAt: true,
			owner: { select: { id: true, name: true } },
		},
	});
	return companies.map((c) => ({
		id: c.id,
		label: c.name,
		link: `/empresas/${c.id}`,
		keys: {
			segment: c.segment ? { key: c.segment, label: c.segment } : undefined,
			owner: c.owner ? { key: c.owner.id, label: c.owner.name } : undefined,
			health: c.health ? { key: c.health, label: HEALTH_LABELS[c.health] } : undefined,
			franchisee: { key: String(c.isFranchisee), label: c.isFranchisee ? "Franqueado" : "Não franqueado" },
			month: monthKey(c.createdAt),
			quarter: quarterOf(monthKey(c.createdAt)),
		},
	}));
}

const STAGE_SORT = ["NEW_LEAD", "PRE_SERVICE", "PRESENTATION", "PROPOSAL", "CONTRACT"];
const STATUS_SORT = ["OPEN", "STAND_BY", "WON", "DECLINED"];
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
