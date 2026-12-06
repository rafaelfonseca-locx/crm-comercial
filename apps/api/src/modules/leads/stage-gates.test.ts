import { describe, expect, it } from "vitest";
import { type GateFacts, missingForStage } from "./stage-gates.js";

const empty: GateFacts = {
	firstContactAt: null,
	meetings: 0,
	hasTrial: false,
	plan: null,
	estimatedValue: null,
	sentProposals: 0,
};

describe("missingForStage", () => {
	it("voltar etapa não tem trava", () => {
		expect(missingForStage("TRIAL", "NEW", empty)).toEqual([]);
	});

	it("pré-atendimento pede o primeiro contato", () => {
		expect(missingForStage("NEW", "QUALIFICATION", empty)).toHaveLength(1);
		expect(missingForStage("NEW", "QUALIFICATION", { ...empty, firstContactAt: new Date() })).toEqual([]);
	});

	it("pular etapas soma as travas do caminho", () => {
		expect(missingForStage("NEW", "TRIAL", empty)).toHaveLength(3);
	});

	it("não cobra de novo as etapas que o lead já passou", () => {
		expect(missingForStage("QUALIFICATION", "MEETING", empty)).toEqual(["Agende a reunião de demonstração"]);
	});

	it("venda aceita plano e valor ou uma proposta enviada", () => {
		const ready = { ...empty, firstContactAt: new Date(), meetings: 1, hasTrial: true };
		expect(missingForStage("TRIAL", "CLOSING", ready)).toHaveLength(1);
		expect(missingForStage("TRIAL", "CLOSING", { ...ready, plan: "Pro", estimatedValue: 1215 })).toEqual([]);
		expect(missingForStage("TRIAL", "CLOSING", { ...ready, sentProposals: 1 })).toEqual([]);
	});
});
