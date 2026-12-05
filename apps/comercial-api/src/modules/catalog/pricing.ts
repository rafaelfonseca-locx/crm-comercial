import { z } from "zod";
import type { PricingModel } from "../../lib/db.js";

/**
 * Formas de cobrança dos modelos de proposta (M2). Cada uma define os campos que o card do negócio mostra
 * e como calcular o valor estimado do negócio, usado no funil, na previsão e nas metas.
 */

export type PricingFieldKey =
	| "baseValue"
	| "feePercent"
	| "contractsQty"
	| "minimumValue"
	| "monthlyValue"
	| "setupValue"
	| "months"
	| "scenario"
	| "unitsQty"
	| "unitPrice"
	| "tier"
	| "fixedValue";

type FieldKind = "currency" | "percent" | "integer" | "text";

export const PRICING_FIELDS: Record<PricingFieldKey, { label: string; kind: FieldKind }> = {
	baseValue: { label: "Valor de base", kind: "currency" },
	feePercent: { label: "% de fee", kind: "percent" },
	contractsQty: { label: "Qtde. de contratos", kind: "integer" },
	minimumValue: { label: "Valor mínimo", kind: "currency" },
	monthlyValue: { label: "Mensalidade", kind: "currency" },
	setupValue: { label: "Setup", kind: "currency" },
	months: { label: "Meses", kind: "integer" },
	scenario: { label: "Cenário", kind: "text" },
	unitsQty: { label: "Qtde. de unidades", kind: "integer" },
	unitPrice: { label: "Preço unitário", kind: "currency" },
	tier: { label: "Faixa", kind: "text" },
	fixedValue: { label: "Fee fixo", kind: "currency" },
};

export type Pricing = Partial<Record<Exclude<PricingFieldKey, "scenario" | "tier">, number>> & {
	scenario?: string;
	tier?: string;
};

type ModelDefinition = {
	label: string;
	description: string;
	fields: PricingFieldKey[];
	compute: (p: Pricing) => number;
};

const n = (value: number | undefined) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const fee = (p: Pricing) => (n(p.baseValue) * n(p.feePercent)) / 100;

export const PRICING_MODELS: Record<PricingModel, ModelDefinition> = {
	SUCCESS_FEE: {
		label: "Success fee",
		description: "% sobre o valor recuperado ou o benefício. Valor estimado = base x % de fee.",
		fields: ["baseValue", "feePercent", "contractsQty"],
		compute: fee,
	},
	MINIMUM_PLUS_FEE: {
		label: "Mínimo + success fee",
		description: "Cobra o maior entre o mínimo e o fee sobre a base estimada.",
		fields: ["minimumValue", "feePercent", "baseValue"],
		compute: (p) => Math.max(n(p.minimumValue), fee(p)),
	},
	MONTHLY_PLUS_FEE: {
		label: "Mensalidade + success fee",
		description: "Valor estimado = mensalidade x meses + base x % de fee.",
		fields: ["monthlyValue", "months", "feePercent", "baseValue"],
		compute: (p) => n(p.monthlyValue) * (p.months ?? 12) + fee(p),
	},
	SETUP_MONTHLY_TERM: {
		label: "Setup + mensalidade + vigência",
		description: "Valor estimado = setup + mensalidade x meses de vigência.",
		fields: ["setupValue", "monthlyValue", "months"],
		compute: (p) => n(p.setupValue) + n(p.monthlyValue) * n(p.months),
	},
	MONTHLY_BY_SCENARIO: {
		label: "Mensalidade por cenário",
		description: "Valor estimado = mensalidade do cenário x meses.",
		fields: ["scenario", "monthlyValue", "months"],
		compute: (p) => n(p.monthlyValue) * (p.months ?? 1),
	},
	UNIT_PRICE: {
		label: "Preço por unidade ou tabela",
		description: "Valor estimado = quantidade x preço unitário.",
		fields: ["unitsQty", "unitPrice"],
		compute: (p) => n(p.unitsQty) * n(p.unitPrice),
	},
	TIERED_PERCENT: {
		label: "% por faixa",
		description: "O % muda conforme a faixa (valor do imóvel, dias de atraso). Valor estimado = base x %.",
		fields: ["baseValue", "tier", "feePercent"],
		compute: fee,
	},
	FIXED_FEE: {
		label: "Fee fixo",
		description: "Valor fechado. Usado pelos serviços que ainda não têm modelo de proposta.",
		fields: ["fixedValue"],
		compute: (p) => n(p.fixedValue),
	},
};

const money = z.coerce.number().min(0, "Valor não pode ser negativo").max(1e12);
const FIELD_SCHEMAS: Record<PricingFieldKey, z.ZodTypeAny> = {
	baseValue: money,
	feePercent: z.coerce.number().min(0, "% não pode ser negativo").max(100, "% acima de 100"),
	contractsQty: z.coerce.number().int().min(0),
	minimumValue: money,
	monthlyValue: money,
	setupValue: money,
	months: z.coerce.number().int().min(0).max(240),
	scenario: z.string().trim().max(120),
	unitsQty: z.coerce.number().int().min(0),
	unitPrice: money,
	tier: z.string().trim().max(120),
	fixedValue: money,
};

/** Mantém só os campos do modelo, valida e descarta vazios. */
export function parsePricing(model: PricingModel, raw: unknown): Pricing {
	const input = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
	const out: Record<string, unknown> = {};
	for (const key of PRICING_MODELS[model].fields) {
		const value = input[key];
		if (value === undefined || value === null || value === "") continue;
		const parsed = FIELD_SCHEMAS[key].safeParse(value);
		if (!parsed.success) throw new Error(`${PRICING_FIELDS[key].label}: ${parsed.error.issues[0]?.message}`);
		out[key] = parsed.data;
	}
	return out as Pricing;
}

/** Valor estimado do negócio em reais, com 2 casas. */
export function computeAmount(model: PricingModel, pricing: Pricing) {
	const value = PRICING_MODELS[model].compute(pricing);
	return Math.round(value * 100) / 100;
}

/** Renegociação: fee em 4 a 10 parcelas conforme os meses negociados (até 12 meses = 4; 24 ou mais = 10). */
export function renegotiationInstallments(months: number) {
	if (months <= 12) return 4;
	if (months >= 24) return 10;
	return 4 + Math.round(((months - 12) / 12) * 6);
}

/** Lista pública dos modelos, para o front montar os campos do card. */
export function pricingModelsCatalog() {
	return (Object.keys(PRICING_MODELS) as PricingModel[]).map((id) => ({
		id,
		label: PRICING_MODELS[id].label,
		description: PRICING_MODELS[id].description,
		fields: PRICING_MODELS[id].fields.map((key) => ({ key, ...PRICING_FIELDS[key] })),
	}));
}

const scenariosSchema = z
	.array(z.object({ label: z.string().trim().min(1).max(80), monthlyValue: money }))
	.max(10)
	.optional();

/** Valores sugeridos de um serviço do catálogo: campos do modelo + cenários (mensalidade por cenário). */
export function parseServiceDefaults(model: PricingModel, raw: unknown) {
	const pricing = parsePricing(model, raw);
	const scenarios =
		model === "MONTHLY_BY_SCENARIO" && raw && typeof raw === "object"
			? scenariosSchema.parse((raw as { scenarios?: unknown }).scenarios)
			: undefined;
	return scenarios?.length ? { ...pricing, scenarios } : pricing;
}
