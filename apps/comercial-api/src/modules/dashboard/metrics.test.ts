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

describe("histórico e reuniões", () => {
	it("chance real de fechar por etapa a partir dos negócios encerrados", async () => {
		const { historicalWinRates } = await import("./metrics.js");
		const rates = historicalWinRates([
			{ status: "WON", stage: "CONTRACT", stages: ["NEW_LEAD", "PROPOSAL", "CONTRACT"] },
			{ status: "DECLINED", stage: "PROPOSAL", stages: ["NEW_LEAD", "PROPOSAL"] },
			{ status: "DECLINED", stage: "NEW_LEAD", stages: ["NEW_LEAD"] },
			{ status: "DECLINED", stage: "PRE_SERVICE", stages: [] },
		]);
		expect(rates.find((r) => r.stage === "NEW_LEAD")).toMatchObject({ closed: 4, won: 1, rate: 25 });
		expect(rates.find((r) => r.stage === "PROPOSAL")).toMatchObject({ closed: 2, won: 1, rate: 50 });
		expect(rates.find((r) => r.stage === "CONTRACT")).toMatchObject({ closed: 1, won: 1, rate: 100 });
	});

	it("reuniões marcadas, realizadas, não realizadas e futuras", async () => {
		const { meetingStats } = await import("./metrics.js");
		const now = d(10);
		const stats = meetingStats(
			[
				{ dueAt: d(2), createdAt: d(1), completedAt: d(2), meetingChannel: "ONLINE" },
				{ dueAt: d(3), createdAt: d(1), completedAt: d(3), meetingChannel: "IN_PERSON" },
				{ dueAt: d(5), createdAt: d(1), completedAt: null, meetingChannel: "ONLINE" },
				{ dueAt: d(12), createdAt: d(1), completedAt: null, meetingChannel: null },
			],
			now,
		);
		expect(stats).toMatchObject({
			scheduled: 4,
			held: 2,
			notHeld: 1,
			upcoming: 1,
			online: 2,
			inPerson: 1,
			noChannel: 1,
			heldOnline: 1,
			heldInPerson: 1,
		});
	});
});
