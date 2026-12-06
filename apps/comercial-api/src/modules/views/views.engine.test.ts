import { describe, expect, it } from "vitest";
import { type Row, aggregate, measureOf } from "./views.engine.js";

const row = (id: number, line: string, amount: number, outcome: Row["outcome"], days: number): Row => ({
	id,
	label: `n${id}`,
	link: "",
	amount,
	weighted: amount / 2,
	days,
	outcome,
	keys: { line: { key: line, label: line } },
});

const rows = [row(1, "Recovery", 100, "WON", 10), row(2, "Recovery", 50, "DECLINED", 20), row(3, "BI", 30, null, 5)];

describe("construtor de visões", () => {
	it("soma, conta e calcula média por grupo", () => {
		expect(aggregate(rows, "line", "amount")).toEqual([
			{ key: "Recovery", label: "Recovery", value: 150, count: 2 },
			{ key: "BI", label: "BI", value: 30, count: 1 },
		]);
		expect(aggregate(rows, "none", "count")).toEqual([{ key: "all", label: "Total", value: 3, count: 3 }]);
		expect(measureOf(rows, "avgDays")).toBeCloseTo(11.7, 1);
		expect(measureOf(rows, "weighted")).toBe(90);
	});

	it("conversão considera só os fechados (ganhos sobre ganhos + declinados)", () => {
		expect(measureOf(rows, "conversion")).toBe(50);
	});

	it("registros sem o campo do agrupamento vão para Não informado", () => {
		expect(aggregate(rows, "owner", "count")).toEqual([{ key: "none", label: "Não informado", value: 3, count: 3 }]);
	});
});
