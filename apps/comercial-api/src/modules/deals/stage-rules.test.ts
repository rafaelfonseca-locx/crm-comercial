import { describe, expect, it } from "vitest";
import { type DealSnapshot, isValidCnpj, missingFor } from "./stage-rules.js";

const base: DealSnapshot = {
	stage: "NEW_LEAD",
	company: { cnpj: null },
	contact: null,
	proposalCount: 0,
};
const fullContact = { name: "Ana", phone: "11999999999", birthday: "1990-05-10" };

describe("campos obrigatórios por etapa", () => {
	it("entrar no pré-atendimento não exige nada", () => {
		expect(missingFor("PRE_SERVICE", base)).toEqual([]);
	});

	it("sair do pré-atendimento exige nome, telefone e aniversário do contato", () => {
		expect(missingFor("PRESENTATION", base)).toEqual(["Contato principal"]);
		expect(missingFor("PRESENTATION", { ...base, contact: { name: "Ana", phone: null, birthday: null } })).toEqual([
			"Telefone do contato",
			"Aniversário do contato",
		]);
		expect(missingFor("PRESENTATION", { ...base, contact: fullContact })).toEqual([]);
	});

	it("proposta exige CNPJ; contrato e ganho exigem também o arquivo da proposta", () => {
		const deal = { ...base, contact: fullContact };
		expect(missingFor("PROPOSAL", deal)).toEqual(["CNPJ da empresa"]);
		expect(missingFor("CONTRACT", { ...deal, company: { cnpj: "11222333000181" } })).toEqual(["Arquivo da proposta"]);
		expect(missingFor("WON", { ...deal, company: { cnpj: "11222333000181" }, proposalCount: 1 })).toEqual([]);
	});

	it("proposta exige valor estimado e mês previsto quando o negócio informa esses campos", () => {
		const deal = { ...base, contact: fullContact, company: { cnpj: "11222333000181" } };
		expect(missingFor("PROPOSAL", { ...deal, amount: 0, expectedMonth: null })).toEqual([
			"Valor estimado",
			"Mês previsto de fechamento",
		]);
		expect(missingFor("PROPOSAL", { ...deal, amount: "1500.00", expectedMonth: new Date() })).toEqual([]);
	});
});

describe("CNPJ", () => {
	it("valida os dígitos verificadores", () => {
		expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
		expect(isValidCnpj("11.222.333/0001-82")).toBe(false);
		expect(isValidCnpj("00000000000000")).toBe(false);
		expect(isValidCnpj("123")).toBe(false);
	});
});
