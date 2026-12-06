import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "../../lib/db.js";
import { notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";

/** Carteira de clientes (M11 / T27): saúde, ação e próximo passo de cada cliente. */
export const portfolioRouter = Router();

const HEALTH = ["HEALTHY", "ADEQUATE_USE", "ATTENTION", "AT_RISK", "CANCELED"] as const;
const userSelect = { id: true, name: true, color: true } as const;

portfolioRouter.get("/", async (req, res) => {
	const where: Prisma.CompanyWhereInput = { customerSince: { not: null } };
	if (req.query.health) where.health = String(req.query.health) as (typeof HEALTH)[number];
	if (req.query.ownerId) where.ownerId = String(req.query.ownerId);
	if (req.query.mine === "true") where.ownerId = req.user.id;
	const search = String(req.query.search ?? "").trim();
	if (search) where.name = { contains: search, mode: "insensitive" };
	const companies = await prisma.company.findMany({
		where,
		select: {
			id: true,
			name: true,
			segment: true,
			cnpj: true,
			customerSince: true,
			health: true,
			healthAction: true,
			nextStep: true,
			nextStepAt: true,
			healthUpdatedAt: true,
			owner: { select: userSelect },
			deals: { select: { id: true, status: true, amount: true, wonAt: true, service: { select: { name: true } } } },
			contracts: { select: { id: true, stage: true, signedAt: true }, orderBy: { signedAt: "desc" } },
			contacts: {
				where: { isPrimary: true },
				select: { name: true, phone: true, email: true, birthday: true },
				take: 1,
			},
		},
		orderBy: [{ nextStepAt: { sort: "asc", nulls: "last" } }, { name: "asc" }],
	});
	const data = companies.map(({ deals, contracts, contacts, ...c }) => {
		const won = deals.filter((d) => d.status === "WON");
		return {
			...c,
			primaryContact: contacts[0] ?? null,
			services: [...new Set(won.map((d) => d.service.name))],
			wonAmount: won.reduce((a, d) => a + Number(d.amount), 0),
			openDeals: deals.filter((d) => d.status === "OPEN").length,
			lastSignedAt: contracts.find((k) => k.signedAt)?.signedAt ?? null,
			pendingContracts: contracts.filter((k) => !["SIGNED", "DECLINED"].includes(k.stage)).length,
		};
	});
	return ok(res, data, data.length);
});

portfolioRouter.get("/:companyId/history", async (req, res) => {
	const events = await prisma.companyHealthEvent.findMany({
		where: { companyId: Number(req.params.companyId) },
		include: { user: { select: { id: true, name: true } } },
		orderBy: { createdAt: "desc" },
		take: 50,
	});
	return ok(res, events);
});

const text = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.nullish()
		.transform((v) => v || null);

portfolioRouter.patch("/:companyId", async (req, res) => {
	const companyId = Number(req.params.companyId);
	const body = parse(
		z.object({
			health: z.enum(HEALTH),
			healthAction: text(500),
			nextStep: text(500),
			nextStepAt: z.coerce.date().nullish(),
			note: text(2000),
			ownerId: z.string().nullish(),
		}),
		req.body,
	);
	const company = await prisma.company.findUnique({
		where: { id: companyId },
		select: { id: true, customerSince: true },
	});
	if (!company) throw notFound("Empresa");
	const now = new Date();
	const updated = await prisma.company.update({
		where: { id: companyId },
		data: {
			health: body.health,
			healthAction: body.healthAction,
			nextStep: body.nextStep,
			nextStepAt: body.nextStepAt ?? null,
			healthUpdatedAt: now,
			customerSince: company.customerSince ?? now,
			...(body.ownerId !== undefined ? { ownerId: body.ownerId } : {}),
			healthEvents: {
				create: {
					health: body.health,
					action: body.healthAction,
					nextStep: body.nextStep,
					note: body.note,
					userId: req.user.id,
				},
			},
		},
	});
	return ok(res, updated);
});

/** Marca uma empresa como cliente da carteira (ex.: cliente antigo, de antes do CRM). */
portfolioRouter.post("/:companyId", async (req, res) => {
	const companyId = Number(req.params.companyId);
	const company = await prisma.company.update({
		where: { id: companyId },
		data: { customerSince: new Date(), health: "HEALTHY", healthUpdatedAt: new Date() },
	});
	return ok(res, company);
});
