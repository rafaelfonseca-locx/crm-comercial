import { describe, expect, it } from "vitest";
import {
	DEFAULT_COMMERCIAL_TERMS,
	campaignPricesSchema,
	commercialTermsSchema,
	documentVersionSchema,
	planTermsSchema,
	readCommercialTerms,
	splitVersions,
} from "./terms.js";

describe("regras comerciais (Anexo III)", () => {
	it("o padrão segue o Anexo III", () => {
		expect(commercialTermsSchema.parse(DEFAULT_COMMERCIAL_TERMS)).toMatchObject({
			preferredPaymentMethod: "CARD",
			adjustmentIndex: "IPCA",
			renewalNoticeDays: 30,
			optOutFromDays: 45,
			optOutUntilDays: 5,
			monthlyCancelNoticeBusinessDays: 3,
			monthlyCancelPenalty: false,
			annualRefund: false,
			upgradeProRata: true,
			downgradeNextCycle: true,
		});
	});

	it("a janela para não renovar precisa começar antes de terminar", () => {
		const result = commercialTermsSchema.safeParse({
			...DEFAULT_COMMERCIAL_TERMS,
			optOutFromDays: 5,
			optOutUntilDays: 5,
		});
		expect(result.success).toBe(false);
	});

	it("exige ao menos uma forma de pagamento", () => {
		const result = commercialTermsSchema.safeParse({
			...DEFAULT_COMMERCIAL_TERMS,
			monthlyRecurringCard: false,
			annualRecurringCard: false,
			annualUpfrontPix: false,
			annualUpfrontCard: false,
		});
		expect(result.success).toBe(false);
	});

	it("sem nada salvo, usa o padrão; com regra salva, completa o que faltar", () => {
		expect(readCommercialTerms(undefined)).toEqual(DEFAULT_COMMERCIAL_TERMS);
		expect(readCommercialTerms({ rules: { renewalNoticeDays: 60 } })).toEqual({
			...DEFAULT_COMMERCIAL_TERMS,
			renewalNoticeDays: 60,
		});
	});

	it("valor salvo inválido volta para o padrão", () => {
		expect(readCommercialTerms({ rules: { optOutFromDays: 1, optOutUntilDays: 10 } })).toEqual(
			DEFAULT_COMMERCIAL_TERMS,
		);
	});
});

describe("condições do plano", () => {
	const basic = {
		monthlyPrice: 490,
		annualPrice: 392,
		maxUsers: 2,
		maxContracts: 35,
		features: ["Cadastros"],
		excluded: ["IA"],
		support: "Suporte por chamado",
	};

	it("aceita preço e limites vazios (Enterprise: sob consulta e sob medida)", () => {
		expect(
			planTermsSchema.safeParse({ ...basic, monthlyPrice: null, annualPrice: null, maxUsers: null, maxContracts: null })
				.success,
		).toBe(true);
	});

	it("o anual não pode custar mais por mês que o mensal", () => {
		expect(planTermsSchema.safeParse({ ...basic, annualPrice: 500 }).success).toBe(false);
	});

	it("aceita centavos e recusa mais de duas casas", () => {
		expect(planTermsSchema.safeParse({ ...basic, annualPrice: 313.6 }).success).toBe(true);
		expect(planTermsSchema.safeParse({ ...basic, annualPrice: 313.605 }).success).toBe(false);
	});
});

describe("preços de campanha", () => {
	it("aceita os preços da Black Friday 2026", () => {
		const prices = [
			{ planName: "Basic", billingCycle: "ANNUAL", price: 313.6 },
			{ planName: "Pro", billingCycle: "ANNUAL", price: 680.4 },
			{ planName: "Premium", billingCycle: "ANNUAL", price: 960 },
		];
		expect(campaignPricesSchema.parse({ prices }).prices).toHaveLength(3);
	});

	it("recusa dois preços para o mesmo plano e ciclo", () => {
		const prices = [
			{ planName: "Basic", billingCycle: "ANNUAL", price: 300 },
			{ planName: "Basic", billingCycle: "ANNUAL", price: 310 },
		];
		expect(campaignPricesSchema.safeParse({ prices }).success).toBe(false);
	});
});

describe("versões dos documentos", () => {
	const v = (id: string, effectiveAt: string, createdAt = effectiveAt) => ({
		id,
		effectiveAt: new Date(effectiveAt),
		createdAt: new Date(createdAt),
	});
	const now = new Date("2026-11-19T12:00:00Z");

	it("vigente é a mais recente já em vigor; futuras ficam agendadas", () => {
		const result = splitVersions([v("1.0", "2026-01-01"), v("1.1", "2026-06-01"), v("2.0", "2027-01-01")], now);
		expect(result.current?.id).toBe("1.1");
		expect(result.previous.map((x) => x.id)).toEqual(["1.0"]);
		expect(result.upcoming.map((x) => x.id)).toEqual(["2.0"]);
	});

	it("mesma data de vigência: vale a publicada por último", () => {
		const result = splitVersions(
			[
				v("1.0", "2026-11-19T00:00:00Z", "2026-11-19T01:00:00Z"),
				v("1.1", "2026-11-19T00:00:00Z", "2026-11-19T02:00:00Z"),
			],
			now,
		);
		expect(result.current?.id).toBe("1.1");
	});

	it("só versões futuras: ainda não há vigente", () => {
		expect(splitVersions([v("1.0", "2027-01-01")], now).current).toBeNull();
	});

	it("link precisa ser https", () => {
		const base = { version: "1.1", effectiveAt: "2026-12-01" };
		expect(documentVersionSchema.safeParse({ ...base, url: "http://www.locx.com.br/x" }).success).toBe(false);
		expect(documentVersionSchema.safeParse({ ...base, url: "https://www.locx.com.br/x" }).success).toBe(true);
	});
});
