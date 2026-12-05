import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "../../lib/db.js";
import { notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { requireManager } from "../../middlewares/auth.js";

/** Parceiros e comissões (T32). */
export const partnersRouter = Router();

const text = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.nullish()
		.transform((v) => v || null);

const schema = z.object({
	name: z.string().trim().min(1, "Informe o nome do parceiro").max(160),
	kind: z.enum(["INDICATOR", "RESELLER", "ALLIANCE", "OTHER"]).default("INDICATOR"),
	document: text(20),
	contactName: text(120),
	email: z
		.string()
		.trim()
		.email("E-mail inválido")
		.nullish()
		.or(z.literal("").transform(() => null)),
	phone: text(40),
	commissionPercent: z.coerce.number().min(0).max(100).default(0),
	notes: text(4000),
	active: z.boolean().default(true),
});

partnersRouter.get("/", async (req, res) => {
	const partners = await prisma.partner.findMany({
		where: req.query.all === "true" ? {} : { active: true },
		orderBy: { name: "asc" },
		include: {
			deals: { select: { id: true, status: true, amount: true } },
			commissions: { select: { amount: true, status: true } },
		},
	});
	const data = partners.map(({ deals, commissions, ...p }) => {
		const sumBy = (status: string) =>
			commissions.filter((c) => c.status === status).reduce((a, c) => a + Number(c.amount), 0);
		return {
			...p,
			deals: deals.length,
			openDeals: deals.filter((d) => d.status === "OPEN" || d.status === "STAND_BY").length,
			won: deals.filter((d) => d.status === "WON").length,
			wonAmount: deals.filter((d) => d.status === "WON").reduce((a, d) => a + Number(d.amount), 0),
			pending: sumBy("PENDING") + sumBy("APPROVED"),
			paid: sumBy("PAID"),
		};
	});
	return ok(res, data, data.length);
});

partnersRouter.post("/", requireManager, async (req, res) => {
	return ok(res, await prisma.partner.create({ data: parse(schema, req.body) }), undefined, 201);
});

partnersRouter.put("/:id", requireManager, async (req, res) => {
	return ok(res, await prisma.partner.update({ where: { id: Number(req.params.id) }, data: parse(schema, req.body) }));
});

partnersRouter.get("/commissions", async (req, res) => {
	const where: Prisma.CommissionWhereInput = {};
	if (req.query.status)
		where.status = { in: String(req.query.status).split(",") as ("PENDING" | "APPROVED" | "PAID" | "CANCELED")[] };
	if (req.query.partnerId) where.partnerId = Number(req.query.partnerId);
	const commissions = await prisma.commission.findMany({
		where,
		orderBy: { createdAt: "desc" },
		include: {
			partner: { select: { id: true, name: true } },
			deal: {
				select: {
					id: true,
					wonAt: true,
					company: { select: { name: true } },
					service: { select: { name: true } },
					owner: { select: { id: true, name: true, color: true } },
				},
			},
		},
	});
	return ok(res, commissions, commissions.length);
});

partnersRouter.patch("/commissions/:id", requireManager, async (req, res) => {
	const body = parse(
		z.object({
			status: z.enum(["PENDING", "APPROVED", "PAID", "CANCELED"]).optional(),
			dueAt: z.coerce.date().nullish(),
			paidAt: z.coerce.date().nullish(),
			notes: text(2000),
		}),
		req.body,
	);
	const current = await prisma.commission.findUnique({ where: { id: Number(req.params.id) } });
	if (!current) throw notFound("Comissão");
	const commission = await prisma.commission.update({
		where: { id: current.id },
		data: {
			...body,
			...(body.status === "PAID" && !current.paidAt && !body.paidAt ? { paidAt: new Date() } : {}),
		},
	});
	return ok(res, commission);
});
