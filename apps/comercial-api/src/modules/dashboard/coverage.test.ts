import { describe, expect, it } from "vitest";
import { pipelineCoverage } from "./coverage.js";

describe("cobertura de pipeline", () => {
	it("considera só o qualificado e mede a concentração", () => {
		const r = pipelineCoverage(
			[
				{ id: 1, stage: "NEW_LEAD", amount: 999, weighted: 50, companyId: 9, company: "Z" },
				{ id: 2, stage: "PROPOSAL", amount: 600, weighted: 300, companyId: 1, company: "A" },
				{ id: 3, stage: "CONTRACT", amount: 200, weighted: 160, companyId: 1, company: "A" },
				{ id: 4, stage: "PRESENTATION", amount: 200, weighted: 50, companyId: 2, company: "B" },
			],
			500,
		);
		expect(r.qualifiedAmount).toBe(1000);
		expect(r.ratio).toBe(2);
		expect(r.weightedRatio).toBe(1.02);
		expect(r.topCompanies[0]).toMatchObject({ company: "A", amount: 800, share: 0.8 });
		expect(r.top5Share).toBe(1);
	});

	it("sem meta restante não calcula a razão", () => {
		expect(pipelineCoverage([], 0).ratio).toBeNull();
	});
});
