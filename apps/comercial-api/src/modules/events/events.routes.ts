import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "../../lib/db.js";
import { notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { requireManager } from "../../middlewares/auth.js";

/** Feiras e eventos (T31): agenda, custos, leads gerados e retorno. */
export const eventsRouter = Router();

const text = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.nullish()
		.transform((v) => v || null);
const money = z.coerce.number().min(0).max(10_000_000).default(0);

const schema = z.object({
	name: z.string().trim().min(1, "Informe o nome do evento").max(200),
	startsAt: z.coerce.date().nullish(),
	endsAt: z.coerce.date().nullish(),
	state: text(2),
	city: text(120),
	kind: text(120),
	segment: text(200),
	site: text(300),
	ticketInfo: text(200),
	schedule: text(120),
	team: text(300),
	attending: z.boolean().default(false),
	ticketCost: money,
	travelCost: money,
	hotelCost: money,
	otherCost: money,
	notes: text(4000),
});

const totalCost = (e: { ticketCost: unknown; travelCost: unknown; hotelCost: unknown; otherCost: unknown }) =>
	Number(e.ticketCost) + Number(e.travelCost) + Number(e.hotelCost) + Number(e.otherCost);

eventsRouter.get("/", async (req, res) => {
	const where: Prisma.EventWhereInput = {};
	const year = Number(req.query.year);
	if (year) where.startsAt = { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) };
	if (req.query.attending === "true") where.attending = true;
	const search = String(req.query.search ?? "").trim();
	if (search) where.name = { contains: search, mode: "insensitive" };
	const events = await prisma.event.findMany({
		where,
		orderBy: [{ startsAt: { sort: "asc", nulls: "last" } }, { name: "asc" }],
		include: {
			deals: { select: { id: true, status: true, amount: true } },
			_count: { select: { prospects: true } },
		},
	});
	const data = events.map(({ deals, ...e }) => {
		const won = deals.filter((d) => d.status === "WON");
		const wonAmount = won.reduce((a, d) => a + Number(d.amount), 0);
		const cost = totalCost(e);
		return {
			...e,
			cost,
			leads: e._count.prospects + deals.length,
			deals: deals.length,
			won: won.length,
			wonAmount,
			roi: cost > 0 ? (wonAmount - cost) / cost : null,
		};
	});
	return ok(res, data, data.length);
});

eventsRouter.get("/:id", async (req, res) => {
	const event = await prisma.event.findUnique({
		where: { id: Number(req.params.id) },
		include: {
			deals: {
				select: {
					id: true,
					status: true,
					stage: true,
					amount: true,
					company: { select: { name: true } },
					service: { select: { name: true } },
					owner: { select: { id: true, name: true, color: true } },
				},
			},
			prospects: {
				select: {
					id: true,
					status: true,
					company: { select: { name: true } },
					owner: { select: { id: true, name: true } },
				},
			},
		},
	});
	if (!event) throw notFound("Evento");
	return ok(res, { ...event, cost: totalCost(event) });
});

eventsRouter.post("/", requireManager, async (req, res) => {
	const event = await prisma.event.create({ data: parse(schema, req.body) });
	return ok(res, event, undefined, 201);
});

eventsRouter.put("/:id", requireManager, async (req, res) => {
	const event = await prisma.event.update({ where: { id: Number(req.params.id) }, data: parse(schema, req.body) });
	return ok(res, event);
});

eventsRouter.delete("/:id", requireManager, async (req, res) => {
	await prisma.event.delete({ where: { id: Number(req.params.id) } });
	return ok(res, { ok: true });
});
