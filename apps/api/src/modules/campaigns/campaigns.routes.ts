import { Prisma } from "@prisma/client";
import { Router } from "express";
import type { AuthUser } from "../../lib/auth.js";
import { HttpError, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { isManager } from "../../middlewares/auth.js";
import { campaignSchema } from "../leads/leads.schemas.js";

/** Campanhas e ofertas (ex.: Black Friday 2026): todos escolhem, só a gestão mantém a lista. */
export const campaignsRouter = Router();

function assertManager(user: AuthUser) {
	if (!isManager(user)) throw new HttpError(403, "Você não tem permissão para realizar esta ação.");
}

function campaignIdParam(value: string | undefined) {
	const id = Number(value);
	if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "Id de campanha inválido");
	return id;
}

async function save<T>(action: () => Promise<T>) {
	try {
		return await action();
	} catch (error) {
		if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
			throw new HttpError(409, "Já existe uma campanha com esse nome");
		}
		if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
			throw new HttpError(404, "Campanha não encontrada");
		}
		throw error;
	}
}

campaignsRouter.get("/", async (_req, res) => {
	const campaigns = await prisma.campaign.findMany({
		orderBy: [{ active: "desc" }, { name: "asc" }],
		include: { _count: { select: { leads: true } } },
	});
	return ok(
		res,
		campaigns.map(({ _count, ...c }) => ({ ...c, leads: _count.leads })),
		campaigns.length,
	);
});

campaignsRouter.post("/", async (req, res) => {
	assertManager(req.user);
	const body = parse(campaignSchema, req.body);
	const campaign = await save(() => prisma.campaign.create({ data: body }));
	return ok(res, campaign, undefined, 201);
});

campaignsRouter.patch("/:id", async (req, res) => {
	assertManager(req.user);
	const id = campaignIdParam(req.params.id);
	const body = parse(campaignSchema.partial(), req.body);
	const campaign = await save(() => prisma.campaign.update({ where: { id }, data: body }));
	return ok(res, campaign);
});
