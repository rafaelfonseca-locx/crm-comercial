import { describe, expect, it } from "vitest";
import { canMoveProposal, describeProposal, discountFromList } from "./proposals.logic.js";

describe("canMoveProposal", () => {
	it("segue rascunho → enviada → aceita ou recusada", () => {
		expect(canMoveProposal("DRAFT", "SENT")).toBe(true);
		expect(canMoveProposal("SENT", "ACCEPTED")).toBe(true);
		expect(canMoveProposal("SENT", "REJECTED")).toBe(true);
		expect(canMoveProposal("DRAFT", "ACCEPTED")).toBe(false);
		expect(canMoveProposal("REJECTED", "SENT")).toBe(true);
	});
});

describe("discountFromList", () => {
	it("calcula o desconto sobre a tabela", () => {
		expect(discountFromList(1215, 972)).toBe(20);
		expect(discountFromList(null, 500)).toBeNull();
	});
});

describe("describeProposal", () => {
	it("resume plano, ciclo, valor e desconto", () => {
		const text = describeProposal({ plan: "Pro", billingCycle: "ANNUAL", monthlyValue: 972, discountPct: 20 });
		expect(text).toContain("Pro anual");
		expect(text).toContain("20% de desconto");
	});
});
