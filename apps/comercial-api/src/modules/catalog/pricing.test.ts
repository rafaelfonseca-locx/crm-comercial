import { describe, expect, it } from "vitest";
import { computeAmount, parsePricing, renegotiationInstallments } from "./pricing.js";

describe("valor do negócio por forma de cobrança", () => {
	it("success fee: base x %", () => {
		expect(computeAmount("SUCCESS_FEE", { baseValue: 500_000, feePercent: 18 })).toBe(90_000);
	});

	it("mínimo + fee: usa o maior", () => {
		expect(computeAmount("MINIMUM_PLUS_FEE", { minimumValue: 18_000, feePercent: 15, baseValue: 50_000 })).toBe(18_000);
		expect(computeAmount("MINIMUM_PLUS_FEE", { minimumValue: 18_000, feePercent: 15, baseValue: 200_000 })).toBe(
			30_000,
		);
	});

	it("mensalidade + fee: 12 meses quando não informado", () => {
		expect(computeAmount("MONTHLY_PLUS_FEE", { monthlyValue: 9_500, feePercent: 15, baseValue: 100_000 })).toBe(
			129_000,
		);
	});

	it("setup + mensalidade + vigência (Sistema LocX RE)", () => {
		expect(computeAmount("SETUP_MONTHLY_TERM", { setupValue: 43_200, monthlyValue: 13_000, months: 36 })).toBe(511_200);
	});

	it("mensalidade por cenário, preço por unidade e fee fixo", () => {
		expect(computeAmount("MONTHLY_BY_SCENARIO", { scenario: "Full time", monthlyValue: 18_152, months: 3 })).toBe(
			54_456,
		);
		expect(computeAmount("UNIT_PRICE", { unitsQty: 10, unitPrice: 460 })).toBe(4_600);
		expect(computeAmount("FIXED_FEE", { fixedValue: 5_000 })).toBe(5_000);
		expect(computeAmount("FIXED_FEE", {})).toBe(0);
	});

	it("parsePricing descarta campos de outro modelo e vazios", () => {
		expect(parsePricing("UNIT_PRICE", { unitsQty: "3", unitPrice: 100, feePercent: 10, setupValue: "" })).toEqual({
			unitsQty: 3,
			unitPrice: 100,
		});
	});

	it("parsePricing recusa % acima de 100", () => {
		expect(() => parsePricing("SUCCESS_FEE", { feePercent: 120 })).toThrow("% de fee");
	});

	it("parcelas da Renegociação", () => {
		expect(renegotiationInstallments(6)).toBe(4);
		expect(renegotiationInstallments(12)).toBe(4);
		expect(renegotiationInstallments(18)).toBe(7);
		expect(renegotiationInstallments(24)).toBe(10);
	});
});
