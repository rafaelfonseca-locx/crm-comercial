import { describe, expect, it } from "vitest";
import { isCommercialConversion, isRePatrimonialConversion } from "./conversions.js";

describe("conversões do RD no CRM comercial", () => {
	it("reconhece os formulários do RE Patrimonial", () => {
		expect(isRePatrimonialConversion("formulario-lp-re_patrimonial")).toBe(true);
		expect(isRePatrimonialConversion("botao-wpp-holding")).toBe(true);
		expect(isRePatrimonialConversion("Agendou_Demonstracao")).toBe(true);
		expect(isRePatrimonialConversion("lp-recovery-varejo")).toBe(false);
	});

	it("sem lista, aceita tudo menos o RE", () => {
		expect(isCommercialConversion("lp-recovery-varejo", [])).toBe(true);
		expect(isCommercialConversion("formulario-lp-re_patrimonial", [])).toBe(false);
		expect(isCommercialConversion(null, [])).toBe(true);
	});

	it("com lista, só os formulários da lista", () => {
		expect(isCommercialConversion("lp-recovery-varejo", ["LP-Recovery-Varejo"])).toBe(true);
		expect(isCommercialConversion("ebook-renegociacao", ["lp-recovery-varejo"])).toBe(false);
		expect(isCommercialConversion("", ["lp-recovery-varejo"])).toBe(true);
	});
});
