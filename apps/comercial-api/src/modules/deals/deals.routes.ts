import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "../../lib/db.js";
import { notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { requireManager } from "../../middlewares/auth.js";
import { dealDetailInclude, dealListInclude } from "./deals.include.js";
import { changeStatus, createDeal, moveStage, requirementsFor, updateDeal } from "./deals.service.js";

export const dealsRouter = Router();

const STAGES = ["NEW_LEAD", "PRE_SERVICE", "PRESENTATION", "PROPOSAL", "CONTRACT"] as const;
const STATUSES = ["OPEN", "STAND_BY", "WON", "DECLINED"] as const;
const REASONS = [
	"PRICE",
	"NO_BUDGET",
	"COMPETITOR",
	"NO_RESPONSE",
	"TIMING",
	"NOT_FIT",
	"INTERNAL_SOLUTION",
	"OTHER",
] as const;

const nullableText = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.nullish()
		.transform((v) => v || null);

const dealFields = {
	serviceId: z.coerce.number().int(),
	contactId: z.coerce.number().int().nullish(),
	ownerId: z.string().nullish(),
	temperature: z.enum(["COLD", "WARM", "HOT"]).nullish(),
	customerType: z.enum(["NEW", "RETURNING"]).optional(),
	source: nullableText(80),
	expectedMonth: z.coerce.date().nullish(),
	assumptions: nullableText(4000),
	pricing: z.record(z.unknown()).optional(),
};

const createSchema = z.object({
	companyId: z.coerce.number({ required_error: "Escolha a empresa" }).int(),
	stage: z.enum(STAGES).optional(),
	...dealFields,
	serviceId: z.coerce.number({ required_error: "Escolha o serviço" }).int(),
});

const updateSchema = z
	.object({
		...dealFields,
		baseReceivedAt: z.coerce.date().nullish(),
		kickoffAt: z.coerce.date().nullish(),
	})
	.partial();

const csv = (value: unknown) =>
	String(value ?? "")
		.split(",")
		.map((v) => v.trim())
		.filter(Boolean);

dealsRouter.get("/", async (req, res) => {
	const q = req.query;
	const where: Prisma.DealWhereInput = {};
	const statuses = csv(q.status).filter((s): s is (typeof STATUSES)[number] =>
		(STATUSES as readonly string[]).includes(s),
	);
	where.status = { in: statuses.length ? statuses : ["OPEN", "STAND_BY"] };
	if (q.ownerId) where.ownerId = q.ownerId === "none" ? null : String(q.ownerId);
	if (q.mine === "true") where.ownerId = req.user.id;
	if (q.serviceId) where.serviceId = Number(q.serviceId);
	if (q.line) where.service = { line: String(q.line) };
	if (q.temperature) where.temperature = String(q.temperature) as "COLD" | "WARM" | "HOT";
	if (q.companyId) where.companyId = Number(q.companyId);
	if (q.stage && (STAGES as readonly string[]).includes(String(q.stage)))
		where.stage = String(q.stage) as (typeof STAGES)[number];
	const search = String(q.search ?? "").trim();
	if (search) {
		where.OR = [
			{ company: { name: { contains: search, mode: "insensitive" } } },
			{ company: { cnpj: { contains: search.replace(/\D/g, "") || search } } },
			{ contact: { name: { contains: search, mode: "insensitive" } } },
			{ service: { name: { contains: search, mode: "insensitive" } } },
		];
	}
	const deals = await prisma.deal.findMany({
		where,
		include: dealListInclude,
		orderBy: [{ stageChangedAt: "desc" }],
		take: 1000,
	});
	return ok(res, deals, deals.length);
});

dealsRouter.get("/:id", async (req, res) => {
	const id = Number(req.params.id);
	const deal = await prisma.deal.findUnique({ where: { id }, include: dealDetailInclude });
	if (!deal) throw notFound("Negócio");
	return ok(res, { ...deal, requirements: await requirementsFor(id) });
});

dealsRouter.get("/:id/history", async (req, res) => {
	const events = await prisma.dealStageEvent.findMany({
		where: { dealId: Number(req.params.id) },
		orderBy: { createdAt: "asc" },
		include: { user: { select: { id: true, name: true } } },
	});
	return ok(res, events);
});

dealsRouter.post("/", async (req, res) => {
	const deal = await createDeal(parse(createSchema, req.body), req.user);
	return ok(res, deal, undefined, 201);
});

dealsRouter.patch("/:id", async (req, res) => {
	const deal = await updateDeal(Number(req.params.id), parse(updateSchema, req.body), req.user);
	return ok(res, deal);
});

dealsRouter.post("/:id/stage", async (req, res) => {
	const { stage } = parse(z.object({ stage: z.enum(STAGES, { required_error: "Escolha a etapa" }) }), req.body);
	return ok(res, await moveStage(Number(req.params.id), stage, req.user));
});

dealsRouter.post("/:id/status", async (req, res) => {
	const body = parse(
		z.object({
			status: z.enum(STATUSES),
			reason: z.enum(REASONS).optional(),
			note: nullableText(2000),
			until: z.coerce.date().nullish(),
		}),
		req.body,
	);
	return ok(res, await changeStatus(Number(req.params.id), body, req.user));
});

dealsRouter.delete("/:id", requireManager, async (req, res) => {
	await prisma.deal.delete({ where: { id: Number(req.params.id) } });
	return ok(res, { ok: true });
});
