import { describe, expect, it } from "vitest";
import { applyLink, classifyReply, outreachLink, whatsappNumber } from "./outreach.text.js";

describe("mensagem de WhatsApp", () => {
	it("monta o link com a convenção de UTMs", () => {
		const link = outreachLink("https://www.locx.com.br", "Recovery Audit", new Date(2026, 11, 6));
		expect(link).toBe(
			"https://www.locx.com.br/?utm_source=whatsapp&utm_medium=prospeccao&utm_campaign=recovery-audit-2026-12",
		);
	});

	it("troca o marcador do link ou põe no fim", () => {
		expect(applyLink("Veja {{link}} e me diga", "L")).toBe("Veja L e me diga");
		expect(applyLink("Sem marcador ", "L")).toBe("Sem marcador\nL");
	});

	it("normaliza o telefone para o WhatsApp", () => {
		expect(whatsappNumber("(11) 98765-4321")).toBe("5511987654321");
		expect(whatsappNumber("+55 11 3333-4444")).toBe("551133334444");
		expect(whatsappNumber("123")).toBeNull();
	});

	it("sugere a situação do aceite pela resposta", () => {
		expect(classifyReply("Sim, pode mandar")).toBe("OPTED_IN");
		expect(classifyReply("sair")).toBe("OPTED_OUT");
		expect(classifyReply("Não tenho interesse, obrigado")).toBe("OPTED_OUT");
		expect(classifyReply("Não sou a Marina, número errado")).toBe("WRONG_NUMBER");
		expect(classifyReply("Qual o preço?")).toBeNull();
	});
});
