import { describe, expect, it } from "vitest";
import { applyLink, classifyReply, outreachLink, replyMessages, whatsappNumber } from "./outreach.text.js";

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

	it("junta mensagens seguidas antes de sugerir", () => {
		expect(classifyReply("Oi\nQuem fala?\nPode mandar sim")).toBe("OPTED_IN");
		expect(classifyReply("Sim\nmas agora não tenho interesse")).toBe("OPTED_OUT");
	});

	it("lê a conversa copiada do WhatsApp e fica só com o que o contato escreveu", () => {
		const conversa = [
			"[10:30, 08/12/2026] Pedro LocX: Oi Marina, aqui é o Pedro da LocX. Se não fizer sentido, é só responder sair.",
			"[10:41, 08/12/2026] Marina Souza: oi pedro",
			"[10:41, 08/12/2026] Marina Souza: pode mandar",
		].join("\n");
		expect(replyMessages(conversa, "Marina Souza")).toEqual(["oi pedro", "pode mandar"]);
		expect(classifyReply(conversa, "Marina")).toBe("OPTED_IN");
		expect(replyMessages("08/12/2026 10:41 - Marina: linha 1\nlinha 2", "Marina")).toEqual(["linha 1\nlinha 2"]);
	});
});
