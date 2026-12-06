import { describe, expect, it } from "vitest";
import { csvCell } from "./export.js";

describe("csvCell", () => {
	it("deixa texto simples como está", () => {
		expect(csvCell("Holding Silva")).toBe("Holding Silva");
		expect(csvCell(null)).toBe("");
	});

	it("põe aspas quando há ; aspas ou quebra de linha", () => {
		expect(csvCell('a;b "c"')).toBe('"a;b ""c"""');
		expect(csvCell("linha 1\nlinha 2")).toBe('"linha 1\nlinha 2"');
	});

	it("neutraliza fórmulas", () => {
		expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
		expect(csvCell("+5511999")).toBe("'+5511999");
	});
});
