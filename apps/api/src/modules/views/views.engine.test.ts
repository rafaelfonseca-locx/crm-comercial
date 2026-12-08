import { describe, expect, it } from "vitest";
import { type Row, aggregate, measureOf, monthKey, quarterOf, seriesOf, sortGroups } from "./views.engine.js";

const row = (id: number, line: string, amount: number, outcome: Row["outcome"], days: number): Row => ({
	id,
	label: `n${id}`,
	link: "",
	amount,
	weighted: amount / 2,
	days,
	outcome,
	keys: { plan: { key: line, label: line } },
});

const rows = [row(1, "Basic", 100, "WON", 10), row(2, "Basic", 50, "LOST", 20), row(3, "Pro", 30, null, 5)];

describe("construtor de visões", () => {
	it("soma, conta e calcula média por grupo", () => {
		expect(aggregate(rows, "plan", "amount")).toEqual([
			{ key: "Basic", label: "Basic", value: 150, count: 2 },
			{ key: "Pro", label: "Pro", value: 30, count: 1 },
		]);
		expect(aggregate(rows, "none", "count")).toEqual([{ key: "all", label: "Total", value: 3, count: 3 }]);
		expect(measureOf(rows, "avgDays")).toBeCloseTo(11.7, 1);
		expect(measureOf(rows, "weighted")).toBe(90);
	});

	it("conversão considera só os fechados (ganhos sobre ganhos + perdidos)", () => {
		expect(measureOf(rows, "conversion")).toBe(50);
	});

	it("registros sem o campo do agrupamento vão para Não informado", () => {
		expect(aggregate(rows, "owner", "count")).toEqual([{ key: "none", label: "Não informado", value: 3, count: 3 }]);
	});

	it("quebra cada grupo pela segunda dimensão", () => {
		const withOwner = rows.map((r, i) => ({
			...r,
			keys: { ...r.keys, owner: { key: `u${i % 2}`, label: `U${i % 2}` } },
		}));
		const [recovery] = aggregate(withOwner, "plan", "amount", "owner");
		expect(recovery.series).toEqual({ u0: { value: 100, count: 1 }, u1: { value: 50, count: 1 } });
		expect(seriesOf(withOwner, "owner", "amount")).toEqual([
			{ key: "u0", label: "U0" },
			{ key: "u1", label: "U1" },
		]);
	});

	it("valor ganho, ticket médio, ciclo e dias na etapa", () => {
		const list = [{ ...rows[0], cycleDays: 12 }, { ...rows[1] }, { ...rows[2], stageDays: 9 }];
		expect(measureOf(list, "wonAmount")).toBe(100);
		expect(measureOf(list, "avgTicket")).toBe(60);
		expect(measureOf(list, "cycleDays")).toBe(12);
		expect(measureOf(list, "stageDays")).toBe(9);
	});

	it("ordena etapas e meses em sequência e deixa Não informado por último", () => {
		const stages = [{ key: "TRIAL" }, { key: "none" }, { key: "NEW" }];
		expect(sortGroups(stages, "stage", () => 0).map((s) => s.key)).toEqual(["NEW", "TRIAL", "none"]);
		const months = [{ key: "2026-03" }, { key: "2026-01" }];
		expect(sortGroups(months, "month", () => 0).map((s) => s.key)).toEqual(["2026-01", "2026-03"]);
	});
});

describe("meses e trimestres", () => {
	it("rótulo curto e trimestre", () => {
		const month = monthKey(new Date(2026, 5, 15));
		expect(month).toEqual({ key: "2026-06", label: "jun/26" });
		expect(quarterOf(month)).toEqual({ key: "2026-T2", label: "2º tri 2026" });
	});
});
