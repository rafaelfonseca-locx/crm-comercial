import { Router } from "express";
import { z } from "zod";
import type { DealStage } from "../../lib/db.js";
import { ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { requireManager } from "../../middlewares/auth.js";
import { DEFAULT_STAGE_PROBABILITIES, STAGE_ORDER } from "../deals/stage-rules.js";

export const goalsRouter = Router();

const PROBABILITIES_KEY = "stageProbabilities";

export async function getStageProbabilities(): Promise<Record<DealStage, number>> {
	const setting = await prisma.setting.findUnique({ where: { key: PROBABILITIES_KEY } });
	return { ...DEFAULT_STAGE_PROBABILITIES, ...((setting?.value as Partial<Record<DealStage, number>>) ?? {}) };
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
	return ok(res, { year, goals: goals.map((g) => ({ ...g, amount: Number(g.amount) })) });
});

/** Grava várias metas de uma vez. Valor 0 ou vazio apaga a meta. */
goalsRouter.put("/", requireManager, async (req, res) => {
	const { items } = parse(
		z.object({
			items: z
				.array(
					z.object({
						month: monthSchema,
						line: z.string().trim().max(60).default(""),
						userId: z.string().default(""),
						amount: z.coerce.number().min(0, "Meta não pode ser negativa").nullable(),
					}),
				)
				.max(2000),
		}),
		req.body,
	);
	for (const item of items) {
		const where = { month_line_userId: { month: item.month, line: item.line, userId: item.userId } };
		if (!item.amount) await prisma.goal.deleteMany({ where: where.month_line_userId });
		else
			await prisma.goal.upsert({
				where,
				create: { month: item.month, line: item.line, userId: item.userId, amount: item.amount },
				update: { amount: item.amount },
			});
	}
	return ok(res, { saved: items.length });
});

goalsRouter.get("/stage-probabilities", async (_req, res) => ok(res, await getStageProbabilities()));

goalsRouter.put("/stage-probabilities", requireManager, async (req, res) => {
	const value = parse(
		z.object(Object.fromEntries(STAGE_ORDER.map((s) => [s, z.coerce.number().int().min(0).max(100)]))),
		req.body,
	);
	await prisma.setting.upsert({
		where: { key: PROBABILITIES_KEY },
		create: { key: PROBABILITIES_KEY, value },
		update: { value },
	});
	return ok(res, value);
});
