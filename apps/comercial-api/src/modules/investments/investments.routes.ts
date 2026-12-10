import { Router } from "express";
import { z } from "zod";
import { notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { requireManager } from "../../middlewares/auth.js";
import { KNOWN_CHANNELS } from "../dashboard/channels.js";

/**
 * Investimentos mensais (marketing por canal, time comercial, produto, eventos). Base do CAC, do payback
 * e do retorno de produto novo. Valores fechados por mês, sem dados pessoais (ex.: folha do time somada).
 */
export const investmentsRouter = Router();

const KINDS = ["MARKETING", "SALES_TEAM", "PRODUCT", "EVENT", "OTHER"] as const;
const schema = z.object({
	month: z.string().regex(/^\d{4}-\d{2}$/, "Mês inválido"),
	kind: z.enum(KINDS),
	channel: z.string().trim().max(80).default(""),
	serviceId: z.coerce.number().int().nullish(),
	amount: z.coerce.number().min(0).max(1e12),
	notes: z
		.string()
		.trim()
		.max(500)
		.nullish()
		.transform((v) => v || null),
});
const toData = (body: z.infer<typeof schema>) => ({
	...body,
	month: new Date(`${body.month}-01T00:00:00Z`),
	serviceId: body.serviceId ?? null,
});

investmentsRouter.get("/investments", requireManager, async (req, res) => {
	const year = Number(req.query.year) || new Date().getUTCFullYear();
	const rows = await prisma.investment.findMany({
		where: { month: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } },
		include: { service: { select: { id: true, name: true } } },
		orderBy: [{ month: "desc" }, { createdAt: "desc" }],
	});
	return ok(res, { year, channels: KNOWN_CHANNELS, rows });
});

investmentsRouter.post("/investments", requireManager, async (req, res) => {
	return ok(res, await prisma.investment.create({ data: toData(parse(schema, req.body)) }), undefined, 201);
});

investmentsRouter.put("/investments/:id", requireManager, async (req, res) => {
	const current = await prisma.investment.findUnique({ where: { id: String(req.params.id) } });
	if (!current) throw notFound("Investimento");
	return ok(res, await prisma.investment.update({ where: { id: current.id }, data: toData(parse(schema, req.body)) }));
});

investmentsRouter.delete("/investments/:id", requireManager, async (req, res) => {
	await prisma.investment.deleteMany({ where: { id: String(req.params.id) } });
	return ok(res, { deleted: true });
});
