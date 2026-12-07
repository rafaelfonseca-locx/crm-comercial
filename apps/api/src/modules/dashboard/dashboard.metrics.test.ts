import { describe, expect, it } from "vitest";
import {
	DEFAULT_STAGE_PROBABILITIES,
	bottlenecks,
	dayKey,
	firstContactStats,
	isStale,
	readGoals,
	readStageProbabilities,
	stageExits,
	stageVelocity,
	startOfWeek,
	trialAccessed,
	trialStats,
	utmOrigins,
	weightedPipeline,
} from "./dashboard.metrics.js";

const DAY = 24 * 60 * 60 * 1000;
const start = new Date("2026-11-01T12:00:00Z");
const plusDays = (days: number) => new Date(start.getTime() + days * DAY);

describe("readStageProbabilities", () => {
	it("completa com o padrão o que não foi salvo", () => {
		expect(readStageProbabilities(null)).toEqual(DEFAULT_STAGE_PROBABILITIES);
		expect(readStageProbabilities({ TRIAL: 60 })).toEqual({ ...DEFAULT_STAGE_PROBABILITIES, TRIAL: 60 });
	});

	it("ignora valores inválidos", () => {
		expect(readStageProbabilities({ TRIAL: 150 })).toEqual(DEFAULT_STAGE_PROBABILITIES);
	});
});

describe("readGoals", () => {
	it("devolve as metas do mês pedido", () => {
		const saved = { "2026-11": [{ userId: "u1", sales: 5, revenue: 2000 }] };
		expect(readGoals(saved, "2026-11")).toEqual([{ userId: "u1", sales: 5, revenue: 2000 }]);
		expect(readGoals(saved, "2026-12")).toEqual([]);
		expect(readGoals("lixo", "2026-11")).toEqual([]);
	});
});

describe("weightedPipeline", () => {
	it("pondera o valor de cada etapa pela probabilidade", () => {
		const result = weightedPipeline(
			[
				{ id: 1, stage: "TRIAL", estimatedValue: 1000 },
				{ id: 2, stage: "TRIAL", estimatedValue: 500 },
				{ id: 3, stage: "CLOSING", estimatedValue: 400 },
			],
			{ ...DEFAULT_STAGE_PROBABILITIES, TRIAL: 50, CLOSING: 100 },
		);
		const trial = result.stages.find((s) => s.stage === "TRIAL");
		expect(trial).toMatchObject({ count: 2, value: 1500, weighted: 750, ids: [1, 2] });
		expect(result.weighted).toBe(1150);
		expect(result.expectedDeals).toBe(2);
	});
});

describe("stageExits / stageVelocity", () => {
	const lead = {
		id: 7,
		createdAt: start,
		stage: "TRIAL" as const,
		events: [
			{ fromStage: null, toStage: "NEW" as const, toStatus: "OPEN" as const, createdAt: start },
			{ fromStage: "NEW" as const, toStage: "MEETING" as const, toStatus: "OPEN" as const, createdAt: plusDays(2) },
			{ fromStage: "MEETING" as const, toStage: "TRIAL" as const, toStatus: "OPEN" as const, createdAt: plusDays(6) },
			{ fromStage: "TRIAL" as const, toStage: "TRIAL" as const, toStatus: "LOST" as const, createdAt: plusDays(13) },
		],
	};

	it("mede quanto tempo o lead ficou em cada etapa e para onde foi", () => {
		expect(stageExits(lead).map((e) => [e.stage, e.days, e.outcome])).toEqual([
			["NEW", 2, "advanced"],
			["MEETING", 4, "advanced"],
			["TRIAL", 7, "dropped"],
		]);
	});

	it("ignora eventos enquanto o lead está fora do pipeline e volta a contar ao reabrir", () => {
		const reopened = {
			...lead,
			events: [
				...lead.events,
				{
					fromStage: "TRIAL" as const,
					toStage: "CLOSING" as const,
					toStatus: "OPEN" as const,
					createdAt: plusDays(20),
				},
				{
					fromStage: "CLOSING" as const,
					toStage: "CLOSING" as const,
					toStatus: "WON" as const,
					createdAt: plusDays(23),
				},
			],
		};
		expect(stageExits(reopened).at(-1)).toMatchObject({ stage: "CLOSING", days: 3, outcome: "advanced" });
	});

	it("só considera as saídas a partir do início do período", () => {
		const rows = stageVelocity([lead], plusDays(3));
		expect(rows.find((r) => r.stage === "NEW")?.exits).toBe(0);
		expect(rows.find((r) => r.stage === "MEETING")).toMatchObject({ exits: 1, avgDays: 4, conversion: 1 });
		expect(rows.find((r) => r.stage === "TRIAL")).toMatchObject({ exits: 1, conversion: 0, droppedIds: [7] });
	});
});

describe("startOfWeek", () => {
	it("volta para a segunda-feira", () => {
		const monday = startOfWeek(new Date(2026, 10, 19, 15));
		expect(monday.getDay()).toBe(1);
		expect(monday.getDate()).toBe(16);
		expect(startOfWeek(new Date(2026, 10, 22)).getDate()).toBe(16);
	});
});

describe("trialStats", () => {
	const trial = (leadId: number, status: "ACTIVE" | "CONVERTED" | "EXPIRED", accessed: boolean) => ({
		leadId,
		status,
		startDate: start,
		endDate: plusDays(7),
		checklist: [{ title: "Check-in de primeiros passos", done: accessed }],
		lead: { wonAt: status === "CONVERTED" ? plusDays(5) : null, lostAt: null },
	});

	it("reconhece o acesso pelo item do roteiro", () => {
		expect(trialAccessed([{ title: "Confirmar primeiro acesso", done: true }])).toBe(true);
		expect(trialAccessed([{ title: "Kickoff", done: true }])).toBe(false);
	});

	it("calcula acesso, conversão e dias até a decisão", () => {
		const stats = trialStats([trial(1, "CONVERTED", true), trial(2, "EXPIRED", false), trial(3, "ACTIVE", true)]);
		expect(stats).toMatchObject({ started: 3, accessed: 2, notAccessed: 1, decided: 2, converted: 1, conversion: 0.5 });
		expect(stats.avgDaysToDecision).toBe(6);
		expect(stats.ids.notAccessed).toEqual([2]);
	});
});

describe("leads parados por etapa", () => {
	const now = new Date("2026-12-10T12:00:00Z");
	const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
	it("lead novo fica parado antes de uma reunião", () => {
		expect(isStale("NEW", daysAgo(2), now)).toBe(true);
		expect(isStale("MEETING", daysAgo(2), now)).toBe(false);
		expect(isStale("MEETING", daysAgo(7), now)).toBe(true);
	});
});

describe("firstContactStats", () => {
	it("mediana, dentro do prazo e pendentes", () => {
		const at = (min: number) => new Date(Date.UTC(2026, 11, 1, 12, min));
		const created = at(0);
		const stats = firstContactStats(
			[
				{ id: 1, createdAt: created, firstContactAt: at(10) },
				{ id: 2, createdAt: created, firstContactAt: at(30) },
				{ id: 3, createdAt: created, firstContactAt: new Date(created.getTime() + 3 * 60 * 60 * 1000) },
				{ id: 4, createdAt: created, firstContactAt: null },
			],
			60,
		);
		expect(stats).toMatchObject({
			total: 4,
			contacted: 3,
			medianMinutes: 30,
			withinSla: 2,
			pending: 1,
			pendingIds: [4],
		});
	});
});

describe("dayKey", () => {
	it("usa a data local, não a UTC", () => {
		const local = new Date(2026, 11, 31, 22, 30);
		expect(dayKey(local)).toBe("2026-12-31");
	});
});

describe("onde o lead trava", () => {
	it("aponta a etapa que mais perde e a mais lenta", () => {
		const velocity = [
			{ stage: "NEW" as const, exits: 10, dropped: 2, conversion: 0.8, avgDays: 1 },
			{ stage: "QUALIFICATION" as const, exits: 8, dropped: 5, conversion: 0.375, avgDays: 4 },
			{ stage: "MEETING" as const, exits: 4, dropped: 1, conversion: 0.75, avgDays: 9 },
			{ stage: "TRIAL" as const, exits: 2, dropped: 2, conversion: 0, avgDays: 20 },
			{ stage: "CLOSING" as const, exits: 0, dropped: 0, conversion: null, avgDays: null },
		];
		const open = [
			{ id: 1, stage: "MEETING" as const, stale: true },
			{ id: 2, stage: "MEETING" as const, stale: false },
		];
		const result = bottlenecks(velocity, open);
		expect(result.biggestLoss).toBe("QUALIFICATION");
		expect(result.slowest).toBe("MEETING");
		const meeting = result.rows.find((r) => r.stage === "MEETING");
		expect(meeting).toMatchObject({ openNow: 2, staleNow: 1, staleIds: [1] });
	});
});

describe("origem por campanha", () => {
	it("agrupa por UTM e soma vendas", () => {
		const rows = utmOrigins([
			{ id: 1, status: "WON", utmSource: "google", utmMedium: "cpc", utmCampaign: "holding", estimatedValue: 490 },
			{ id: 2, status: "OPEN", utmSource: "Google", utmMedium: "CPC", utmCampaign: "holding", estimatedValue: null },
			{ id: 3, status: "OPEN", utmSource: null, utmMedium: null, utmCampaign: null, estimatedValue: null },
		]);
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ leads: 2, won: 1, wonValue: 490, wonIds: [1] });
	});
});
