import { Prisma } from "@prisma/client";
import { Router } from "express";
import type { AuthUser } from "../../lib/auth.js";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { isManager } from "../../middlewares/auth.js";
import {
	COMMERCIAL_TERMS_KEY,
	DOCUMENT_KEYS,
	type DocumentKey,
	campaignPricesSchema,
	commercialTermsSchema,
	documentVersionSchema,
	planTermsSchema,
	readCommercialTerms,
	splitVersions,
} from "./terms.js";

/** Termos e condições padrão do RE Patrimonial: todos consultam, só a gestão edita. */
export const termsRouter = Router();

function assertManager(user: AuthUser) {
	if (!isManager(user)) throw new HttpError(403, "Só a gestão pode alterar os termos e condições.");
}

const toNumber = (value: Prisma.Decimal | null) => (value === null ? null : Number(value));
const personSelect = { select: { id: true, name: true } } as const;

async function loadDocuments() {
	const now = new Date();
	const documents = await prisma.termsDocument.findMany({
		orderBy: { position: "asc" },
		include: { versions: { include: { createdBy: personSelect } } },
	});
	return documents.map(({ versions, ...doc }) => ({ ...doc, ...splitVersions(versions, now) }));
}

async function loadPlans() {
	const plans = await prisma.plan.findMany({ orderBy: { position: "asc" }, include: { updatedBy: personSelect } });
	return plans.map((p) => ({ ...p, monthlyPrice: toNumber(p.monthlyPrice), annualPrice: toNumber(p.annualPrice) }));
}

async function loadCommercial() {
	const setting = await prisma.setting.findUnique({ where: { key: COMMERCIAL_TERMS_KEY } });
	const stored = setting?.value as { updatedBy?: { id: string; name: string } } | undefined;
	return {
		rules: readCommercialTerms(setting?.value),
		updatedAt: setting?.updatedAt ?? null,
		updatedBy: stored?.updatedBy ?? null,
	};
}

async function loadCampaignPrices() {
	const campaigns = await prisma.campaign.findMany({
		orderBy: [{ active: "desc" }, { name: "asc" }],
		select: {
			id: true,
			name: true,
			active: true,
			prices: { select: { planName: true, billingCycle: true, price: true }, orderBy: { plan: { position: "asc" } } },
		},
	});
	return campaigns.map((c) => ({ ...c, prices: c.prices.map((p) => ({ ...p, price: Number(p.price) })) }));
}

termsRouter.get("/", async (_req, res) => {
	const [documents, plans, commercial, campaigns] = await Promise.all([
		loadDocuments(),
		loadPlans(),
		loadCommercial(),
		loadCampaignPrices(),
	]);
	return ok(res, { documents, plans, commercial, campaigns });
});

/** Publica nova versão de um documento (a anterior fica no histórico). */
termsRouter.post("/documents/:key/versions", async (req, res) => {
	assertManager(req.user);
	const key = req.params.key as DocumentKey;
	if (!DOCUMENT_KEYS.includes(key)) throw notFound("Documento");
	const body = parse(documentVersionSchema, req.body);
	try {
		await prisma.termsDocumentVersion.create({ data: { ...body, documentKey: key, createdById: req.user.id } });
	} catch (error) {
		if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
			throw new HttpError(409, `A versão ${body.version} já existe para este documento`);
		}
		throw error;
	}
	const documents = await loadDocuments();
	return ok(
		res,
		documents.find((d) => d.key === key),
		undefined,
		201,
	);
});

/** Remove uma versão publicada por engano. A única versão do documento não pode sair. */
termsRouter.delete("/documents/:key/versions/:id", async (req, res) => {
	assertManager(req.user);
	const version = await prisma.termsDocumentVersion.findFirst({
		where: { id: req.params.id, documentKey: req.params.key },
	});
	if (!version) throw notFound("Versão");
	const count = await prisma.termsDocumentVersion.count({ where: { documentKey: version.documentKey } });
	if (count <= 1) throw new HttpError(400, "O documento precisa de ao menos uma versão");
	await prisma.termsDocumentVersion.delete({ where: { id: version.id } });
	return ok(res, { id: version.id });
});

termsRouter.put("/plans/:name", async (req, res) => {
	assertManager(req.user);
	const body = parse(planTermsSchema, req.body);
	const existing = await prisma.plan.findUnique({ where: { name: req.params.name } });
	if (!existing) throw notFound("Plano");
	await prisma.plan.update({
		where: { name: existing.name },
		data: { ...body, support: body.support ?? null, updatedById: req.user.id },
	});
	const plans = await loadPlans();
	return ok(
		res,
		plans.find((p) => p.name === existing.name),
	);
});

termsRouter.put("/commercial", async (req, res) => {
	assertManager(req.user);
	const rules = parse(commercialTermsSchema, req.body);
	const value = { rules, updatedBy: { id: req.user.id, name: req.user.name } } as Prisma.InputJsonObject;
	await prisma.setting.upsert({
		where: { key: COMMERCIAL_TERMS_KEY },
		create: { key: COMMERCIAL_TERMS_KEY, value },
		update: { value },
	});
	return ok(res, await loadCommercial());
});

/** Preço especial da campanha por plano e ciclo. Envia a lista completa (vazia tira os preços). */
termsRouter.put("/campaigns/:id/prices", async (req, res) => {
	assertManager(req.user);
	const campaignId = Number(req.params.id);
	if (!Number.isInteger(campaignId) || campaignId <= 0) throw new HttpError(400, "Id de campanha inválido");
	const { prices } = parse(campaignPricesSchema, req.body);
	const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
	if (!campaign) throw notFound("Campanha");
	const plans = await prisma.plan.findMany({ select: { name: true } });
	const unknown = prices.find((p) => !plans.some((plan) => plan.name === p.planName));
	if (unknown) throw new HttpError(400, `Plano desconhecido: ${unknown.planName}`);
	await prisma.$transaction([
		prisma.campaignPlanPrice.deleteMany({ where: { campaignId } }),
		prisma.campaignPlanPrice.createMany({ data: prices.map((p) => ({ ...p, campaignId })) }),
	]);
	const campaigns = await loadCampaignPrices();
	return ok(
		res,
		campaigns.find((c) => c.id === campaignId),
	);
});
