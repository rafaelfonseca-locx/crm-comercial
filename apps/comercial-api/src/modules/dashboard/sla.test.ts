import { describe, expect, it } from "vitest";
import { type SlaDeal, slaInsights } from "./sla.js";

const t = (h: number) => new Date(Date.UTC(2026, 0, 1) + h * 3600_000);
const deal = (over: Partial<SlaDeal>): SlaDeal => ({
	id: 1,
	createdAt: t(0),
	firstContactAt: null,
	firstMeetingAt: null,
	owner: "Ana",
	channel: "Site",
	service: "BI",
	status: "OPEN",
	...over,
});

describe("SLA de resposta e primeira reunião", () => {
	it("mede mediana, % no prazo e lista quem estourou", () => {
		const r = slaInsights(
			[
				deal({ id: 1, firstContactAt: t(2), firstMeetingAt: t(24 * 3) }),
				deal({ id: 2, firstContactAt: t(30), owner: "Bia" }),
				deal({ id: 3 }),
				deal({ id: 4, createdAt: t(99) }),
			],
			24,
			7,
			t(100),
		);
		expect(r.total.medianResponseHours).toBe(16);
		expect(r.total.withinSla).toBeCloseTo(1 / 3);
		expect(r.total.medianDaysToMeeting).toBe(3);
		expect(r.breached.map((b) => b.id)).toEqual([3]);
		expect(r.byOwner.find((o) => o.name === "Bia")?.withinSla).toBe(0);
	});
});
