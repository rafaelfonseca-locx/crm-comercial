import { describe, expect, it } from "vitest";
import { type Agreement, calculateReferral } from "./partner-agreement.js";

const base: Agreement = {
	agreementType: "REFERRAL_ONLY",
	discountType: null,
	discountValue: null,
	commissionType: null,
	commissionValue: null,
	commissionMonths: null,
};

describe("calculateReferral", () => {
	it("só indicação: sem desconto e remuneração não se aplica", () => {
		expect(calculateReferral(base, 500)).toEqual({
			referralDiscount: null,
			commissionAmount: null,
			commissionStatus: "NOT_APPLICABLE",
		});
	});

	it("desconto percentual para o indicado, sem remuneração", () => {
		const result = calculateReferral(
			{ ...base, agreementType: "DISCOUNT", discountType: "PERCENT", discountValue: 10 },
			499,
		);
		expect(result).toEqual({ referralDiscount: 49.9, commissionAmount: null, commissionStatus: "NOT_APPLICABLE" });
	});

	it("desconto fixo não passa da mensalidade", () => {
		const result = calculateReferral(
			{ ...base, agreementType: "DISCOUNT", discountType: "FIXED", discountValue: 900 },
			500,
		);
		expect(result.referralDiscount).toBe(500);
	});

	it("remuneração percentual sobre a mensalidade com desconto, pelos meses do acordo", () => {
		const result = calculateReferral(
			{
				agreementType: "DISCOUNT_AND_COMMISSION",
				discountType: "PERCENT",
				discountValue: 10,
				commissionType: "PERCENT",
				commissionValue: 20,
				commissionMonths: 12,
			},
			500,
		);
		expect(result).toEqual({ referralDiscount: 50, commissionAmount: 1080, commissionStatus: "PENDING" });
	});

	it("remuneração percentual recorrente (sem meses) fica por mês", () => {
		const result = calculateReferral(
			{ ...base, agreementType: "COMMISSION", commissionType: "PERCENT", commissionValue: 15 },
			400,
		);
		expect(result.commissionAmount).toBe(60);
	});

	it("valor fixo por venda não depende da mensalidade", () => {
		const result = calculateReferral(
			{ ...base, agreementType: "COMMISSION", commissionType: "FIXED", commissionValue: 300 },
			null,
		);
		expect(result).toEqual({ referralDiscount: null, commissionAmount: 300, commissionStatus: "PENDING" });
	});

	it("desconto na assinatura do parceiro multiplica pelos meses", () => {
		const result = calculateReferral(
			{
				...base,
				agreementType: "COMMISSION",
				commissionType: "SUBSCRIPTION_DISCOUNT",
				commissionValue: 50,
				commissionMonths: 6,
			},
			500,
		);
		expect(result.commissionAmount).toBe(300);
	});

	it("percentual sem valor mensal: remuneração pendente sem valor calculado", () => {
		const result = calculateReferral(
			{ ...base, agreementType: "COMMISSION", commissionType: "PERCENT", commissionValue: 10 },
			null,
		);
		expect(result).toEqual({ referralDiscount: null, commissionAmount: null, commissionStatus: "PENDING" });
	});
});
