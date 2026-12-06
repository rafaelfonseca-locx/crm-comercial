import { describe, expect, it } from "vitest";
import { cleanPage, fromRdLead, touchLabel, touchesFromPayload } from "./tracking.js";

describe("origem dos leads", () => {
	it("lê primeira e última conversão do RD", () => {
		const touches = touchesFromPayload({
			first_conversion: {
				content: { identificador: "ebook-recovery" },
				conversion_origin: { source: "google", medium: "cpc", campaign: "recovery-varejo-2026-11" },
			},
			last_conversion: {
				content: { identificador: "fale-com-especialista" },
				conversion_origin: { source: "rd-email", medium: "email", campaign: "nutricao-recovery" },
			},
		});
		expect(touches).toHaveLength(2);
		expect(touches[0]).toMatchObject({
			source: "google",
			campaign: "recovery-varejo-2026-11",
			conversion: "ebook-recovery",
		});
		expect(touches[1]).toMatchObject({ source: "rd-email", medium: "email", conversion: "fale-com-especialista" });
	});

	it("lê UTMs da URL da página quando o formulário não manda os campos", () => {
		const [touch] = touchesFromPayload({
			page: "https://www.locx.com.br/recovery/?utm_source=linkedin&utm_medium=cpc&utm_campaign=recovery-2026-12",
		});
		expect(touch).toMatchObject({
			source: "linkedin",
			medium: "cpc",
			campaign: "recovery-2026-12",
			page: "www.locx.com.br/recovery",
		});
	});

	it("não cria ponto de contato vazio", () => {
		expect(touchesFromPayload({ company: "X" })).toEqual([]);
	});

	it("resume a origem e limpa a página", () => {
		expect(touchLabel({ source: "google", medium: "cpc", campaign: "x" })).toBe("google / cpc · x");
		expect(touchLabel(null)).toBe("Sem origem");
		expect(cleanPage("locx.com.br/a?b=1")).toBe("locx.com.br/a");
	});

	it("converte o lead do RD para a entrada de leads", () => {
		const lead = fromRdLead({
			name: "Ana Souza",
			email: "ANA@EMPRESA.COM",
			company: "Empresa X",
			custom_fields: { cf_servico_de_interesse: "Recovery" },
		});
		expect(lead).toMatchObject({
			company: "Empresa X",
			email: "ana@empresa.com",
			service: "Recovery",
			contactName: "Ana Souza",
		});
	});
});
