import { describe, expect, it } from "vitest";
import { CADENCES, cadenceByKey, renderMessage } from "./cadence.defaults.js";

describe("cadências", () => {
	it("têm chaves únicas e ao menos dois toques", () => {
		expect(new Set(CADENCES.map((c) => c.key)).size).toBe(CADENCES.length);
		for (const c of CADENCES) expect(c.steps.length).toBeGreaterThanOrEqual(2);
	});

	it("pós-proposta segue D0, D2, D5 e D10 somando os intervalos", () => {
		const steps = cadenceByKey("PROPOSAL")?.steps ?? [];
		const days: number[] = [];
		for (const step of steps) days.push((days.at(-1) ?? 0) + step.afterDays);
		expect(days).toEqual([0, 2, 5, 10]);
	});

	it("monta a mensagem com os dados do negócio", () => {
		expect(renderMessage("Oi {{contato}}, {{empresa}} {{x}}", { contato: "Ana", empresa: "ACME" })).toBe(
			"Oi Ana, ACME ",
		);
	});
});
