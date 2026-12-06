import { describe, expect, it } from "vitest";
import { type ProposalData, fillTemplate, percentInWords, renderProposalHtml } from "./proposal-document.js";

const data: ProposalData = {
	company: { name: "Loja <Teste>", cnpj: "12345678000190" },
	contact: { name: "Ana" },
	service: { name: "Renegociação", pricingModel: "SUCCESS_FEE", proposalTemplate: null },
	owner: { name: "Executivo" },
	pricing: { baseValue: 100000, feePercent: 15 },
	amount: 15000,
	assumptions: null,
};

describe("proposta a partir do modelo", () => {
	it("escreve o percentual por extenso", () => {
		expect(percentInWords(15)).toBe("15% (quinze por cento)");
	});

	it("preenche os campos", () => {
		const text = fillTemplate("{{empresa}} | {{cnpj}} | {{contato}} | {{percentual}} | {{x}}", data);
		expect(text).toBe("Loja <Teste> | 12.345.678/0001-90 | Ana | 15% (quinze por cento) | ");
	});

	it("usa o modelo do serviço e escapa HTML", () => {
		const html = renderProposalHtml(data);
		expect(html).toContain("Renegociação de aluguel");
		expect(html).toContain("15% (quinze por cento)");
		expect(html).toContain("Loja &lt;Teste&gt;");
		expect(html).not.toContain("{{");
	});
});
