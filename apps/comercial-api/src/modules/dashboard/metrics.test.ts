import { describe, expect, it } from "vitest";
import { averageDaysInStage, isStalled, isWithoutContact, stageConversion, weightedAmount } from "./metrics.js";

const d = (day: number) => new Date(Date.UTC(2027, 0, day));

describe("painéis", () => {
	it("valor ponderado pela chance da etapa", () => {
		const probs = { NEW_LEAD: 5, PRE_SERVICE: 10, PRESENTATION: 25, PROPOSAL: 50, CONTRACT: 80 };
		expect(weightedAmount({ amount: 100_000, stage: "PROPOSAL" }, probs)).toBe(50_000);
	});

	it("conversão entre etapas, contando etapas puladas e ganhos", () => {
		const events = [
			{ dealId: 1, toStage: "NEW_LEAD" as const, createdAt: d(1) },
			{ dealId: 1, toStage: "PRE_SERVICE" as const, createdAt: d(2) },
			{ dealId: 2, toStage: "NEW_LEAD" as const, createdAt: d(1) },
			{ dealId: 3, toStage: "NEW_LEAD" as const, createdAt: d(1) },
			{ dealId: 3, toStage: "PROPOSAL" as const, createdAt: d(5) },
			{ dealId: 3, toStage: "CONTRACT" as const, createdAt: d(8) },
		];
		const result = stageConversion(events, new Set([3]));
		expect(result[0]).toMatchObject({ stage: "NEW_LEAD", reached: 3, advanced: 2 });
		expect(result[1]).toMatchObject({ stage: "PRE_SERVICE", reached: 2, advanced: 1, rate: 0.5 });
		expect(result[4]).toMatchObject({ stage: "CONTRACT", reached: 1, advanced: 1, rate: 1 });
	});

	it("tempo médio por etapa só com passagens concluídas", () => {
		const events = [
			{ dealId: 1, toStage: "NEW_LEAD" as const, createdAt: d(1) },
			{ dealId: 1, toStage: "PRE_SERVICE" as const, createdAt: d(3) },
			{ dealId: 2, toStage: "NEW_LEAD" as const, createdAt: d(1) },
			{ dealId: 2, toStage: "NEW_LEAD" as const, createdAt: d(2) },
			{ dealId: 2, toStage: "PRE_SERVICE" as const, createdAt: d(5) },
		];
		const result = averageDaysInStage(events);
		expect(result[0]).toEqual({ stage: "NEW_LEAD", days: 3, samples: 2 });
		expect(result[1]).toEqual({ stage: "PRE_SERVICE", days: null, samples: 0 });
	});

	it("negócio travado e sem contato", () => {
		const now = d(20);
		expect(isStalled({ stage: "PROPOSAL", stageChangedAt: d(1) }, now)).toBe(true);
		expect(isStalled({ stage: "PROPOSAL", stageChangedAt: d(10) }, now)).toBe(false);
		expect(isWithoutContact({ lastContactAt: d(18), createdAt: d(1) }, now)).toBe(false);
		expect(isWithoutContact({ lastContactAt: null, createdAt: d(1) }, now)).toBe(true);
	});
});
