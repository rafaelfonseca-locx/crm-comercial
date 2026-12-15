import { describe, expect, it } from "vitest";
import { type HygieneDeal, hygieneSummary } from "./hygiene.js";

const now = new Date("2026-03-01T12:00:00Z");
const deal = (over: Partial<HygieneDeal>): HygieneDeal => ({
	id: 1,
	stage: "PROPOSAL",
	amount: 1000,
	expectedMonth: new Date("2026-03-01"),
	stageChangedAt: new Date("2026-02-25"),
	hasNextStep: true,
	ownerId: "a",
	...over,
});

describe("higiene dos dados", () => {
	it("conta % sem próximo passo, sem valor, sem mês e parados", () => {
		const r = hygieneSummary(
			[
				deal({ id: 1 }),
				deal({ id: 2, hasNextStep: false, amount: 0 }),
				deal({ id: 3, expectedMonth: null, stageChangedAt: new Date("2026-01-01"), ownerId: "b" }),
				deal({ id: 4, hasNextStep: false }),
			],
			now,
		);
		expect(r.total.noNextStep).toBe(0.5);
		expect(r.total.noAmount).toBe(0.25);
		expect(r.total.clean).toBe(0.25);
		expect(r.ids.stalled).toEqual([3]);
		expect(r.byOwner.find((o) => o.ownerId === "b")?.noExpectedMonth).toBe(1);
	});
});
