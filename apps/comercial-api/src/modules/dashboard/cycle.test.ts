import { describe, expect, it } from "vitest";
import { cycleInsights, stagePassages } from "./cycle.js";

const d = (day: number) => new Date(Date.UTC(2026, 0, day));

describe("lead time do ciclo de venda", () => {
	const won = {
		status: "WON",
		createdAt: d(1),
		wonAt: d(21),
		closedAt: d(21),
		service: "Recovery",
		owner: "Ana",
		events: [
			{ toStage: "NEW_LEAD" as const, createdAt: d(1) },
			{ toStage: "PRESENTATION" as const, createdAt: d(3) },
			{ toStage: "PRESENTATION" as const, createdAt: d(4) },
			{ toStage: "PROPOSAL" as const, createdAt: d(11) },
		],
	};
	it("tempo em cada etapa, inclusive até o ganho", () => {
		expect(stagePassages(won)).toEqual([
			{ stage: "NEW_LEAD", days: 2 },
			{ stage: "PRESENTATION", days: 8 },
			{ stage: "PROPOSAL", days: 10 },
		]);
	});

	it("negócio em andamento não conta a etapa atual", () => {
		const open = { ...won, status: "OPEN", wonAt: null, closedAt: null };
		expect(stagePassages(open).map((p) => p.stage)).toEqual(["NEW_LEAD", "PRESENTATION"]);
	});

	it("agrupa por serviço e executivo e aponta a etapa mais lenta", () => {
		const lost = {
			...won,
			status: "DECLINED",
			wonAt: null,
			closedAt: d(11),
			owner: "Bruno",
			events: won.events.slice(0, 2),
		};
		const r = cycleInsights([won, lost]);
		expect(r.overall?.won).toMatchObject({ avg: 20, samples: 1 });
		expect(r.overall?.lost).toMatchObject({ avg: 10, samples: 1 });
		expect(r.byService[0]).toMatchObject({ name: "Recovery", slowestStage: "PROPOSAL" });
		expect(r.byOwner.find((o) => o.name === "Bruno")?.byStage.PRESENTATION).toMatchObject({ avg: 8, samples: 1 });
	});
});
