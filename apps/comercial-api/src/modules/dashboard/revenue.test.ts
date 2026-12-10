import { describe, expect, it } from "vitest";
import { type ForecastDeal, addMonths, forecastHorizons, revenueForecast, revenueSplit } from "./revenue.js";

const probabilities = { NEW_LEAD: 5, PRE_SERVICE: 10, PRESENTATION: 25, PROPOSAL: 50, CONTRACT: 80 };

describe("receita por tipo", () => {
	it("separa mensalidade, entrega e success fee conforme o modelo", () => {
		expect(
			revenueSplit("MONTHLY_PLUS_FEE", { monthlyValue: 1000, months: 6, baseValue: 10000, feePercent: 10 }, 7000),
		).toMatchObject({ recurring: 6000, successFee: 1000, delivery: 0, monthly: 1000, months: 6 });
		expect(revenueSplit("SETUP_MONTHLY_TERM", { setupValue: 500, monthlyValue: 100, months: 12 }, 1700)).toMatchObject({
			recurring: 1200,
			delivery: 500,
		});
		expect(revenueSplit("MINIMUM_PLUS_FEE", { minimumValue: 300, baseValue: 10000, feePercent: 5 }, 500)).toMatchObject(
			{
				delivery: 300,
				successFee: 200,
			},
		);
	});

	it("sem campos de preço, usa o valor do negócio no tipo do modelo", () => {
		expect(revenueSplit("SUCCESS_FEE", {}, 900).successFee).toBe(900);
		expect(revenueSplit("MONTHLY_BY_SCENARIO", {}, 1200)).toMatchObject({ recurring: 1200, monthly: 100, months: 12 });
	});
});

describe("previsão mês a mês", () => {
	it("espalha a mensalidade, pondera pela etapa e separa o compromisso", () => {
		const deals: ForecastDeal[] = [
			{
				status: "OPEN",
				stage: "CONTRACT",
				amount: 300,
				month: "2026-01",
				split: { recurring: 300, delivery: 0, successFee: 0, monthly: 100, months: 3 },
			},
			{
				status: "OPEN",
				stage: "PROPOSAL",
				amount: 1000,
				month: "2026-02",
				split: { recurring: 0, delivery: 0, successFee: 1000, monthly: 0, months: 0 },
			},
			{
				status: "WON",
				stage: "CONTRACT",
				amount: 200,
				month: "2025-12",
				split: { recurring: 200, delivery: 0, successFee: 0, monthly: 100, months: 2 },
			},
		];
		const rows = revenueForecast(deals, probabilities, "2026-01", 12);
		expect(rows[0]).toMatchObject({ committed: { recurring: 100 }, weighted: { recurring: 80 }, contracted: 100 });
		expect(rows[1].weighted.successFee).toBe(500);
		expect(rows[1].gross.successFee).toBe(1000);
		expect(rows[3].gross.recurring).toBe(0);
		const [three] = forecastHorizons(rows);
		expect(three.committed.recurring).toBe(300);
		expect(three.contracted).toBe(100);
	});

	it("soma meses atravessando o ano", () => {
		expect(addMonths("2026-11", 3)).toBe("2027-02");
	});
});
