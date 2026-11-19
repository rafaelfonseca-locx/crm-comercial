import { z } from "zod";

/**
 * Termos e condições padrão do RE Patrimonial: documentos com versão, condições por plano,
 * regras comerciais (Anexo III) e preços de campanha. Só a gestão edita; todos consultam.
 */

export const DOCUMENT_KEYS = [
	"GENERAL",
	"ANNEX_I_SLA",
	"ANNEX_II_PRIVACY",
	"ANNEX_III_COMMERCIAL",
	"ANNEX_IV_REQUIREMENTS",
] as const;
export type DocumentKey = (typeof DOCUMENT_KEYS)[number];

export const COMMERCIAL_TERMS_KEY = "terms.commercial";

export const PAYMENT_METHODS = ["CARD", "PIX", "BOLETO"] as const;

const days = (label: string, max = 365) =>
	z
		.number({ required_error: `${label} é obrigatório`, invalid_type_error: `${label} é obrigatório` })
		.int(`${label}: use um número inteiro`)
		.min(0, `${label} não pode ser negativo`)
		.max(max, `${label}: no máximo ${max}`);

/** Regras comerciais padrão (Anexo III). Os números são em dias, salvo indicação. */
export const commercialTermsSchema = z
	.object({
		// Pagamento
		preferredPaymentMethod: z.enum(PAYMENT_METHODS),
		monthlyRecurringCard: z.boolean(),
		annualRecurringCard: z.boolean(),
		annualUpfrontPix: z.boolean(),
		annualUpfrontCard: z.boolean(),
		// Reajuste
		adjustmentIndex: z.string().trim().min(1, "Índice de reajuste é obrigatório").max(30),
		adjustmentEveryMonths: days("Periodicidade do reajuste", 60).min(1, "Periodicidade do reajuste: mínimo 1 mês"),
		// Renovação (anual)
		autoRenewal: z.boolean(),
		renewalNoticeDays: days("Aviso de renovação"),
		optOutFromDays: days("Início da janela para não renovar"),
		optOutUntilDays: days("Fim da janela para não renovar"),
		// Cancelamento
		monthlyCancelNoticeBusinessDays: days("Aviso de cancelamento do mensal", 60),
		monthlyCancelPenalty: z.boolean(),
		annualRefund: z.boolean(),
		// Mudança de plano
		upgradeProRata: z.boolean(),
		downgradeNextCycle: z.boolean(),
		notes: z.string().trim().max(2000).nullish(),
	})
	.superRefine((value, ctx) => {
		if (value.optOutFromDays <= value.optOutUntilDays) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["optOutFromDays"],
				message: "A janela para não renovar deve começar antes do fim (ex.: de 45 a 5 dias antes)",
			});
		}
		if (
			!value.monthlyRecurringCard &&
			!value.annualRecurringCard &&
			!value.annualUpfrontPix &&
			!value.annualUpfrontCard
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["monthlyRecurringCard"],
				message: "Deixe ao menos uma forma de pagamento",
			});
		}
	});
export type CommercialTerms = z.infer<typeof commercialTermsSchema>;

/** Valores iniciais do Anexo III, usados enquanto a gestão não salva outros. */
export const DEFAULT_COMMERCIAL_TERMS: CommercialTerms = {
	preferredPaymentMethod: "CARD",
	monthlyRecurringCard: true,
	annualRecurringCard: true,
	annualUpfrontPix: true,
	annualUpfrontCard: true,
	adjustmentIndex: "IPCA",
	adjustmentEveryMonths: 12,
	autoRenewal: true,
	renewalNoticeDays: 30,
	optOutFromDays: 45,
	optOutUntilDays: 5,
	monthlyCancelNoticeBusinessDays: 3,
	monthlyCancelPenalty: false,
	annualRefund: false,
	upgradeProRata: true,
	downgradeNextCycle: true,
	notes: null,
};

/** Lê o que está salvo; campos que faltarem (ex.: regra nova) vêm do padrão. */
export function readCommercialTerms(stored: unknown): CommercialTerms {
	const value = stored && typeof stored === "object" ? (stored as { rules?: unknown }).rules : undefined;
	const merged = { ...DEFAULT_COMMERCIAL_TERMS, ...(value && typeof value === "object" ? value : {}) };
	const parsed = commercialTermsSchema.safeParse(merged);
	return parsed.success ? parsed.data : DEFAULT_COMMERCIAL_TERMS;
}

const money = z
	.number({ invalid_type_error: "Valor inválido" })
	.min(0, "O valor deve ser positivo")
	.max(1_000_000, "Valor muito alto")
	.multipleOf(0.01, "Use no máximo 2 casas decimais");
const limit = z.number({ invalid_type_error: "Limite inválido" }).int("Use um número inteiro").min(1).max(100_000);
const items = z.array(z.string().trim().min(1).max(80)).max(30);

/** Condições padrão de um plano. Preço vazio = sob consulta; limite vazio = sob medida. */
export const planTermsSchema = z
	.object({
		monthlyPrice: money.nullable(),
		annualPrice: money.nullable(),
		maxUsers: limit.nullable(),
		maxContracts: limit.nullable(),
		features: items,
		excluded: items,
		support: z.string().trim().max(120).nullish(),
	})
	.refine((p) => p.monthlyPrice === null || p.annualPrice === null || p.annualPrice <= p.monthlyPrice, {
		path: ["annualPrice"],
		message: "O valor mensal do anual não pode ser maior que o do mensal",
	});

export const documentVersionSchema = z.object({
	version: z.string({ required_error: "Versão é obrigatória" }).trim().min(1, "Versão é obrigatória").max(20),
	url: z
		.string({ required_error: "Link é obrigatório" })
		.trim()
		.url("Link inválido")
		.max(500)
		.refine((u) => u.startsWith("https://"), "Use um link https://"),
	effectiveAt: z.coerce.date({
		required_error: "Início da vigência é obrigatório",
		invalid_type_error: "Data inválida",
	}),
	notes: z.string().trim().max(500).nullish(),
});

/** Preços de campanha: substitui a lista inteira da campanha. */
export const campaignPricesSchema = z.object({
	prices: z
		.array(
			z.object({
				planName: z.string().trim().min(1).max(60),
				billingCycle: z.enum(["MONTHLY", "ANNUAL"]),
				price: money,
			}),
		)
		.max(20)
		.refine(
			(list) => new Set(list.map((p) => `${p.planName}:${p.billingCycle}`)).size === list.length,
			"Cada plano e ciclo só pode ter um preço",
		),
});

type VersionLike = { id: string; effectiveAt: Date; createdAt: Date };

/**
 * Separa as versões de um documento: a vigente (mais recente já em vigor), as agendadas
 * (vigência futura) e as anteriores.
 */
export function splitVersions<T extends VersionLike>(versions: T[], now = new Date()) {
	const sorted = [...versions].sort(
		(a, b) => b.effectiveAt.getTime() - a.effectiveAt.getTime() || b.createdAt.getTime() - a.createdAt.getTime(),
	);
	const upcoming = sorted.filter((v) => v.effectiveAt > now).reverse();
	const inForce = sorted.filter((v) => v.effectiveAt <= now);
	return { current: inForce[0] ?? null, upcoming, previous: inForce.slice(1) };
}
