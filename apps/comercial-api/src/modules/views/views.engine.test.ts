import { describe, expect, it } from "vitest";
import { type Row, aggregate, measureOf, seriesOf, sortGroups } from "./views.engine.js";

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

	it("quebra cada grupo pela segunda dimensão", () => {
		const withOwner = rows.map((r, i) => ({
			...r,
			keys: { ...r.keys, owner: { key: `u${i % 2}`, label: `U${i % 2}` } },
		}));
		const [recovery] = aggregate(withOwner, "line", "amount", "owner");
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
		const stages = [{ key: "PROPOSAL" }, { key: "none" }, { key: "NEW_LEAD" }];
		expect(sortGroups(stages, "stage", () => 0).map((s) => s.key)).toEqual(["NEW_LEAD", "PROPOSAL", "none"]);
		const months = [{ key: "2026-03" }, { key: "2026-01" }];
		expect(sortGroups(months, "month", () => 0).map((s) => s.key)).toEqual(["2026-01", "2026-03"]);
	});
});
