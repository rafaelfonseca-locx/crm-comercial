import { z } from "zod";
import type { AuthUser } from "../../lib/auth.js";
import type { DealStage, Prisma } from "../../lib/db.js";
import { prisma } from "../../lib/prisma.js";
import { localMonthKey } from "../../lib/time.js";
import { isManager } from "../../middlewares/auth.js";
import { CONTRACT_STAGE_LABELS } from "../contracts/contracts.rules.js";
import { STAGE_LABELS } from "../deals/stage-rules.js";
import { getStageProbabilities } from "../goals/goals.routes.js";

/**
 * Construtor de visões (T37). As medidas são uma lista fechada calculada aqui no servidor,
 * para que "valor vendido" seja o mesmo número em todas as visões. Vendedor só vê os próprios registros.
 */

export const SUBJECTS = ["deals", "meetings", "tasks", "contracts", "companies"] as const;
export const MEASURES = ["count", "amount", "weighted", "avgDays", "conversion"] as const;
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
	"customerType",
	"franchisee",
	"contractStage",
	"meetingKind",
	"meetingChannel",
	"health",
	"taskState",
] as const;
export const CHARTS = ["number", "bars", "line", "funnel", "table"] as const;

export const viewConfigSchema = z.object({
	subject: z.enum(SUBJECTS),
	measure: z.enum(MEASURES).default("count"),
	groupBy: z.enum(GROUPS).default("none"),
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
		measures: ["count", "amount", "weighted", "avgDays", "conversion"],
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
			"customerType",
			"franchisee",
		],
	},
	meetings: {
		measures: ["count"],
		groups: ["none", "owner", "meetingKind", "meetingChannel", "month", "service", "line"],
	},
	tasks: { measures: ["count"], groups: ["none", "owner", "taskState", "month", "service", "line"] },
	contracts: { measures: ["count", "avgDays"], groups: ["none", "contractStage", "owner", "month", "segment"] },
	companies: { measures: ["count"], groups: ["none", "segment", "owner", "health", "franchisee", "month"] },
};

export type Row = {
	id: number | string;
	label: string;
	link: string;
	keys: Partial<Record<(typeof GROUPS)[number], { key: string; label: string }>>;
	amount?: number;
	weighted?: number;
	days?: number | null;
	outcome?: "WON" | "DECLINED" | null;
};

export type Group = { key: string; label: string; value: number; count: number };

/** Junta as linhas por grupo e calcula a medida. Função pura, testada. */
export function aggregate(rows: Row[], groupBy: ViewConfig["groupBy"], measure: ViewConfig["measure"]): Group[] {
	const groups = new Map<string, { label: string; rows: Row[] }>();
	for (const row of rows) {
		const k =
			groupBy === "none"
				? { key: "all", label: "Total" }
				: (row.keys[groupBy] ?? { key: "none", label: "Não informado" });
		const g = groups.get(k.key) ?? { label: k.label, rows: [] };
		g.rows.push(row);
		groups.set(k.key, g);
	}
	return [...groups.entries()].map(([key, g]) => ({
		key,
		label: g.label,
		count: g.rows.length,
		value: measureOf(g.rows, measure),
	}));
}

export function measureOf(rows: Row[], measure: ViewConfig["measure"]) {
	switch (measure) {
		case "amount":
			return rows.reduce((a, r) => a + (r.amount ?? 0), 0);
		case "weighted":
			return rows.reduce((a, r) => a + (r.weighted ?? 0), 0);
		case "avgDays": {
			const days = rows.map((r) => r.days).filter((d): d is number => typeof d === "number");
			return days.length ? Math.round((days.reduce((a, d) => a + d, 0) / days.length) * 10) / 10 : 0;
		}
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

const monthKey = (date: Date | null | undefined, dateOnly = false) =>
	date
		? dateOnly
			? { key: date.toISOString().slice(0, 7), label: date.toISOString().slice(0, 7) }
			: { key: localMonthKey(date), label: localMonthKey(date) }
		: undefined;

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
				company: { select: { name: true, segment: true, isFranchisee: true } },
				service: { select: { id: true, name: true, line: true } },
				owner: { select: { id: true, name: true } },
			},
		});
		return deals.map((d) => {
			const amount = Number(d.amount);
			const dateValue = d[config.dateField];
			return {
				id: d.id,
				label: `${d.company.name} · ${d.service.name}`,
				link: `/negocios/${d.id}`,
				amount,
				weighted: d.status === "OPEN" ? (amount * probabilities[d.stage as DealStage]) / 100 : 0,
				days: daysBetween(d.createdAt, d.closedAt ?? new Date()),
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
					month: monthKey(dateValue, config.dateField === "expectedMonth"),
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
		},
	}));
}

const STAGE_SORT = ["NEW_LEAD", "PRE_SERVICE", "PRESENTATION", "PROPOSAL", "CONTRACT"];

export async function runView(config: ViewConfig, user: AuthUser, drillKey?: string) {
	const rows = await loadRows(config, user);
	let groups = aggregate(rows, config.groupBy, config.measure);
	if (config.groupBy === "month") groups.sort((a, b) => a.key.localeCompare(b.key));
	else if (config.groupBy === "stage") groups.sort((a, b) => STAGE_SORT.indexOf(a.key) - STAGE_SORT.indexOf(b.key));
	else groups = groups.sort((a, b) => b.value - a.value);
	const total = measureOf(rows, config.measure);
	const drill =
		drillKey === undefined
			? undefined
			: rows
					.filter((r) => {
						if (drillKey === "all") return true;
						const k = config.groupBy === "none" ? "all" : (r.keys[config.groupBy]?.key ?? "none");
						return k === drillKey;
					})
					.slice(0, 500)
					.map((r) => ({ id: r.id, label: r.label, link: r.link, amount: r.amount ?? null }));
	return { groups, total, count: rows.length, drill };
}
