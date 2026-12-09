import { Router } from "express";
import { z } from "zod";
import type { DealStage } from "../../lib/db.js";
import { HttpError, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { requireManager } from "../../middlewares/auth.js";
import { MIN_HISTORY_SAMPLES, historicalWinRates } from "../dashboard/metrics.js";
import { DEFAULT_STAGE_PROBABILITIES, STAGE_ORDER } from "../deals/stage-rules.js";

export const goalsRouter = Router();

const PROBABILITIES_KEY = "stageProbabilities";

/**
 * Como a chance de fechar por etapa é escolhida:
 * - default: números genéricos de mercado (não vêm dos dados da LocX);
 * - historical: taxa real dos negócios encerrados nos últimos 24 meses (etapa com poucos casos usa o padrão);
 * - custom: números definidos pela gestão.
 */
export type ProbabilityMode = "default" | "historical" | "custom";
type StoredProbabilities = { mode?: ProbabilityMode; values?: Partial<Record<DealStage, number>> } & Partial<
	Record<DealStage, number>
>;

const HISTORY_MONTHS = 24;

/** Taxa histórica de ganho por etapa (negócios ganhos ou declinados nos últimos 24 meses). */
export async function stageWinHistory() {
	const since = new Date();
	since.setUTCMonth(since.getUTCMonth() - HISTORY_MONTHS);
	const closed = await prisma.deal.findMany({
		where: { status: { in: ["WON", "DECLINED"] }, closedAt: { gte: since } },
		select: { status: true, stage: true, stageEvents: { select: { toStage: true } } },
	});
	return historicalWinRates(
		closed.map((d) => ({
			status: d.status as "WON" | "DECLINED",
			stage: d.stage,
			stages: d.stageEvents.map((e) => e.toStage),
		})),
	);
}

export async function getStageProbabilityInfo() {
	const [setting, history] = await Promise.all([
		prisma.setting.findUnique({ where: { key: PROBABILITIES_KEY } }),
		stageWinHistory(),
	]);
	const stored = (setting?.value as StoredProbabilities | null) ?? {};
	// Valor antigo (só os números) = definido pela gestão
	const legacy = STAGE_ORDER.some((s) => typeof stored[s] === "number");
	const mode: ProbabilityMode = stored.mode ?? (legacy ? "custom" : "default");
	const custom = stored.values ?? (legacy ? stored : {});
	const values = {} as Record<DealStage, number>;
	const origin = {} as Record<DealStage, ProbabilityMode>;
	for (const stage of STAGE_ORDER) {
		const h = history.find((r) => r.stage === stage);
		const customValue = custom[stage];
		if (mode === "historical" && h && h.rate !== null && h.closed >= MIN_HISTORY_SAMPLES) {
			values[stage] = h.rate;
			origin[stage] = "historical";
		} else if (mode === "custom" && typeof customValue === "number") {
			values[stage] = customValue;
			origin[stage] = "custom";
		} else {
			values[stage] = DEFAULT_STAGE_PROBABILITIES[stage];
			origin[stage] = "default";
		}
	}
	return {
		mode,
		values,
		origin,
		defaults: DEFAULT_STAGE_PROBABILITIES,
		history,
		minSamples: MIN_HISTORY_SAMPLES,
		historyMonths: HISTORY_MONTHS,
		// Alguma etapa ainda usa o número genérico
		usesDefaults: STAGE_ORDER.some((s) => origin[s] === "default"),
		updatedAt: setting?.updatedAt ?? null,
	};
}

export async function getStageProbabilities(): Promise<Record<DealStage, number>> {
	return (await getStageProbabilityInfo()).values;
}

const monthSchema = z
	.string()
	.regex(/^\d{4}-\d{2}$/, "Mês inválido (use AAAA-MM)")
	.transform((v) => new Date(`${v}-01T00:00:00.000Z`));

goalsRouter.get("/", async (req, res) => {
	const year = Number(req.query.year) || new Date().getUTCFullYear();
	const goals = await prisma.goal.findMany({
		where: { month: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } },
		orderBy: [{ month: "asc" }, { line: "asc" }],
	});
	return ok(res, { year, goals: goals.map((g) => ({ ...g, amount: Number(g.amount), count: g.count ?? 0 })) });
});

/**
 * Grava várias metas de uma vez, em reais (`amount`) e/ou em quantidade de negócios ganhos (`count`).
 * Campo ausente não muda; 0 ou vazio limpa. Sem valor e sem quantidade, a meta é apagada.
 */
goalsRouter.put("/", requireManager, async (req, res) => {
	const { items } = parse(
		z.object({
			items: z
				.array(
					z.object({
						month: monthSchema,
						line: z.string().trim().max(60).default(""),
						userId: z.string().default(""),
						serviceId: z.coerce.number().int().min(0).default(0),
						amount: z.coerce.number().min(0, "Meta não pode ser negativa").nullable().optional(),
						count: z.coerce.number().int().min(0, "Meta não pode ser negativa").nullable().optional(),
					}),
				)
				.max(4000),
		}),
		req.body,
	);
	for (const item of items) {
		const key = { month: item.month, line: item.line, userId: item.userId, serviceId: item.serviceId };
		const current = await prisma.goal.findUnique({ where: { month_line_userId_serviceId: key } });
		const amount = item.amount === undefined ? Number(current?.amount ?? 0) : (item.amount ?? 0);
		const count = item.count === undefined ? (current?.count ?? 0) : (item.count ?? 0);
		if (!amount && !count) await prisma.goal.deleteMany({ where: key });
		else
			await prisma.goal.upsert({
				where: { month_line_userId_serviceId: key },
				create: { ...key, amount, count: count || null },
				update: { amount, count: count || null },
			});
	}
	return ok(res, { saved: items.length });
});

goalsRouter.get("/stage-probabilities", async (_req, res) => ok(res, await getStageProbabilityInfo()));

goalsRouter.put("/stage-probabilities", requireManager, async (req, res) => {
	const body = parse(
		z.object({
			mode: z.enum(["default", "historical", "custom"]),
			values: z
				.object(Object.fromEntries(STAGE_ORDER.map((s) => [s, z.coerce.number().int().min(0).max(100)])))
				.optional(),
		}),
		req.body,
	);
	if (body.mode === "custom" && !body.values) throw new HttpError(400, "Informe a chance de cada etapa");
	const value = { mode: body.mode, ...(body.mode === "custom" ? { values: body.values } : {}) };
	await prisma.setting.upsert({
		where: { key: PROBABILITIES_KEY },
		create: { key: PROBABILITIES_KEY, value },
		update: { value },
	});
	return ok(res, await getStageProbabilityInfo());
});
