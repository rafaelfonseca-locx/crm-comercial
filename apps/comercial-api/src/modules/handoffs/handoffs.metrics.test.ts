import { describe, expect, it } from "vitest";
import { type HandoffRow, handoffMetrics } from "./handoffs.metrics.js";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const row = (over: Partial<HandoffRow>): HandoffRow => ({
	scopeStatus: "PENDING",
	promisedAt: d("2026-03-01"),
	startedAt: null,
	deliveredAt: null,
	wonAt: d("2026-01-01"),
	successFeeEstimate: 0,
	successFeeActual: null,
	marginPlanned: null,
	marginActual: null,
	satisfaction: null,
	amount: 1000,
	...over,
});

describe("indicadores do handoff", () => {
	it("compara prometido x entregue, prazo, success fee e satisfação", () => {
		const m = handoffMetrics(
			[
				row({
					scopeStatus: "FULL",
					deliveredAt: d("2026-02-20"),
					successFeeEstimate: 100,
					successFeeActual: 80,
					satisfaction: 10,
				}),
				row({
					scopeStatus: "PARTIAL",
					deliveredAt: d("2026-03-11"),
					satisfaction: 5,
					marginPlanned: 40,
					marginActual: 30,
				}),
				row({ promisedAt: d("2026-02-01"), successFeeEstimate: 50 }),
			],
			d("2026-04-01"),
		);
		expect(m.pending).toBe(1);
		expect(m.scope.fullRate).toBe(0.5);
		expect(m.deadline.onTimeRate).toBe(0.5);
		expect(m.deadline.late).toBe(1);
		expect(m.deadline.avgSlipDays).toBe(0.5);
		expect(m.successFee.accuracy).toBe(0.8);
		expect(m.successFee.pendingEstimate).toBe(50);
		expect(m.margin).toEqual({ samples: 1, planned: 40, actual: 30 });
		expect(m.satisfaction.nps).toBe(0);
	});

	it("sem registros devolve nulos, não divide por zero", () => {
		const m = handoffMetrics([]);
		expect(m.scope.fullRate).toBeNull();
		expect(m.successFee.accuracy).toBeNull();
		expect(m.satisfaction.nps).toBeNull();
	});
});
