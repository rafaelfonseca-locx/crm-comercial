import { Router } from "express";
import { z } from "zod";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { requireManager } from "../../middlewares/auth.js";
import { PROPOSAL_FIELDS, defaultProposalTemplate } from "../proposals/proposal-document.js";
import { SERVICE_LINES } from "./catalog.defaults.js";
import { parseServiceDefaults, pricingModelsCatalog } from "./pricing.js";

export const catalogRouter = Router();

const MODELS = [
	"SUCCESS_FEE",
	"MINIMUM_PLUS_FEE",
	"MONTHLY_PLUS_FEE",
	"SETUP_MONTHLY_TERM",
	"MONTHLY_BY_SCENARIO",
	"UNIT_PRICE",
	"TIERED_PERCENT",
	"FIXED_FEE",
] as const;

const serviceSchema = z.object({
	name: z.string({ required_error: "Nome é obrigatório" }).trim().min(1, "Nome é obrigatório").max(80),
	line: z.string({ required_error: "Linha de serviço é obrigatória" }).trim().min(1, "Linha é obrigatória").max(60),
	pricingModel: z.enum(MODELS, { required_error: "Forma de cobrança é obrigatória" }),
	defaultPricing: z.record(z.unknown()).default({}),
	description: z
		.string()
		.trim()
		.max(2000)
		.nullish()
		.transform((v) => v || null),
	active: z.boolean().optional(),
	sortOrder: z.coerce.number().int().optional(),
	proposalTemplate: z
		.string()
		.max(60_000)
		.nullish()
		.transform((v) => (v?.trim() ? v : null)),
	/** Margem prevista (%) do modelo de precificação/DRE */
	marginPercent: z.coerce.number().min(-100).max(100).nullish(),
});

function cleanDefaults(model: (typeof MODELS)[number], raw: unknown) {
	try {
		return parseServiceDefaults(model, raw);
	} catch (error) {
		throw new HttpError(400, error instanceof Error ? error.message : "Valores padrão inválidos");
	}
}

/** Modelo de proposta do serviço: o editado pelo gestor ou, se vazio, o modelo padrão (dos .docx). */
catalogRouter.get("/services/:id/proposal-template", async (req, res) => {
	const service = await prisma.service.findUnique({ where: { id: Number(req.params.id) } });
	if (!service) throw notFound("Serviço");
	return ok(res, {
		template: service.proposalTemplate ?? defaultProposalTemplate(service.name),
		custom: !!service.proposalTemplate,
		fields: PROPOSAL_FIELDS,
	});
});

catalogRouter.get("/pricing-models", (_req, res) => ok(res, pricingModelsCatalog()));

catalogRouter.get("/services", async (req, res) => {
	const services = await prisma.service.findMany({
		where: req.query.includeInactive === "true" ? {} : { active: true },
		orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
		include: { _count: { select: { deals: true } } },
	});
	const lines = [...new Set([...SERVICE_LINES, ...services.map((s) => s.line)])];
	return ok(res, { services, lines });
});

catalogRouter.post("/services", requireManager, async (req, res) => {
	const body = parse(serviceSchema, req.body);
	const service = await prisma.service.create({
		data: { ...body, defaultPricing: cleanDefaults(body.pricingModel, body.defaultPricing) },
	});
	return ok(res, service, undefined, 201);
});

catalogRouter.patch("/services/:id", requireManager, async (req, res) => {
	const id = Number(req.params.id);
	const body = parse(serviceSchema.partial(), req.body);
	const current = await prisma.service.findUniqueOrThrow({ where: { id } });
	const model = body.pricingModel ?? current.pricingModel;
	if (body.pricingModel && body.pricingModel !== current.pricingModel) {
		const deals = await prisma.deal.count({ where: { serviceId: id } });
		if (deals > 0)
			throw new HttpError(409, "Este serviço já tem negócios: crie um serviço novo para mudar a forma de cobrança");
	}
	const service = await prisma.service.update({
		where: { id },
		data: {
			...body,
			defaultPricing:
				body.defaultPricing || body.pricingModel
					? cleanDefaults(model, body.defaultPricing ?? current.defaultPricing)
					: undefined,
		},
	});
	return ok(res, service);
});
