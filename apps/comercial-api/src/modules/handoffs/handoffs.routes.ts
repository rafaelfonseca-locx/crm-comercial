import { Router } from "express";
import type { Prisma } from "../../lib/db.js";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { isManager } from "../../middlewares/auth.js";
import { handoffDeliverySchema, handoffPromiseSchema, toDay } from "./handoffs.schema.js";
import { savePromise } from "./handoffs.service.js";

/** Registro de handoff (venda → operação): o prometido no ganho e o realizado pela operação. */
export const handoffsRouter = Router();

const dealSelect = {
	id: true,
	amount: true,
	wonAt: true,
	status: true,
	ownerId: true,
	company: { select: { id: true, name: true } },
	service: { select: { id: true, name: true, line: true } },
	owner: { select: { id: true, name: true, color: true } },
} satisfies Prisma.DealSelect;

handoffsRouter.get("/handoffs", async (req, res) => {
	const status = typeof req.query.status === "string" ? req.query.status : undefined;
	const rows = await prisma.handoff.findMany({
		where: {
			...(status ? { scopeStatus: status as never } : {}),
			...(isManager(req.user) || req.query.all ? {} : { deal: { ownerId: req.user.id } }),
		},
		include: { deal: { select: dealSelect } },
		orderBy: { promisedAt: "asc" },
		take: 500,
	});
	return ok(res, rows);
});

handoffsRouter.get("/deals/:id/handoff", async (req, res) => {
	const row = await prisma.handoff.findUnique({ where: { dealId: Number(req.params.id) } });
	return ok(res, row);
});

handoffsRouter.put("/deals/:id/handoff", async (req, res) => {
	const dealId = Number(req.params.id);
	const deal = await prisma.deal.findUnique({ where: { id: dealId }, select: { ownerId: true } });
	if (!deal) throw notFound("Negócio");
	if (!isManager(req.user) && deal.ownerId !== req.user.id)
		throw new HttpError(403, "Só o responsável ou um gestor altera o prometido na venda");
	return ok(res, await savePromise(dealId, parse(handoffPromiseSchema, req.body), req.user.id));
});

/** Realizado pela operação (qualquer usuário: a operação pode não ser dona do negócio). */
handoffsRouter.patch("/deals/:id/handoff/delivery", async (req, res) => {
	const dealId = Number(req.params.id);
	const current = await prisma.handoff.findUnique({ where: { dealId } });
	if (!current) throw new HttpError(409, "Registre o handoff do negócio antes");
	const body = parse(handoffDeliverySchema, req.body);
	const { startedAt, deliveredAt, ...rest } = body;
	return ok(
		res,
		await prisma.handoff.update({
			where: { dealId },
			data: {
				...rest,
				...(startedAt !== undefined ? { startedAt: toDay(startedAt) } : {}),
				...(deliveredAt !== undefined ? { deliveredAt: toDay(deliveredAt) } : {}),
			},
		}),
	);
});
