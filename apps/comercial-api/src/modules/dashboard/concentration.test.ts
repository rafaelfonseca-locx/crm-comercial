import { describe, expect, it } from "vitest";
import { concentrationInsights } from "./concentration.js";

const d = (s: string) => new Date(`${s}T12:00:00Z`);
const current = { start: d("2026-01-01"), end: d("2027-01-01") };
const previous = { start: d("2025-01-01"), end: d("2026-01-01") };

describe("concentração e retenção", () => {
	it("mede o peso dos maiores, expansão e retenção", () => {
		const r = concentrationInsights(
			[
				{ companyId: 1, company: "A", amount: 100, wonAt: d("2025-03-01") },
				{ companyId: 2, company: "B", amount: 100, wonAt: d("2025-04-01") },
				{ companyId: 1, company: "A", amount: 600, wonAt: d("2026-02-01") },
				{ companyId: 3, company: "C", amount: 400, wonAt: d("2026-05-01") },
			],
			current,
			previous,
			new Set([2]),
		);
		expect(r.top1Share).toBe(0.6);
		expect(r.expansionRevenue).toBe(600);
		expect(r.newRevenue).toBe(400);
		expect(r.retention).toBe(0.5);
		expect(r.canceled).toBe(1);
	});
});
