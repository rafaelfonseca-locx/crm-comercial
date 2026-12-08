import { describe, expect, it } from "vitest";
import { humanizeText } from "./humanize.js";

describe("humanizador da mensagem da IA", () => {
	it("tira abertura de chatbot e muletas sem mexer no resto", () => {
		const text =
			'Claro! Olá Marina, aqui é o Pedro da LocX.\nNa verdade, vi que a Rede X abriu 12 lojas.\n{{link}}\nPosso mandar conteúdos por aqui? Se não fizer sentido, é só responder "sair".';
		expect(humanizeText(text)).toBe(
			'Olá Marina, aqui é o Pedro da LocX.\nVi que a Rede X abriu 12 lojas.\n{{link}}\nPosso mandar conteúdos por aqui? Se não fizer sentido, é só responder "sair".',
		);
	});

	it("troca palavras típicas de IA e corta despedida", () => {
		expect(humanizeText("Podemos alavancar o resultado.\nEspero que isso ajude!")).toBe(
			"Podemos aumentar o resultado.",
		);
	});

	it("não estraga texto que já está bom", () => {
		const text = "Oi João, tudo bem? Sou a Maria, da LocX.\n{{link}}";
		expect(humanizeText(text)).toBe(text);
	});
});
