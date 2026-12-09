import { describe, expect, it } from "vitest";
import { leadChannel } from "./channels.js";

describe("canal de chegada", () => {
	it("usa o primeiro ponto de contato antes da origem digitada", () => {
		expect(leadChannel({ source: "RD Station", touch: { source: "google", medium: "cpc" } })).toBe("Google");
		expect(leadChannel({ source: "Site", touch: { source: "whatsapp", medium: null } })).toBe("WhatsApp");
	});

	it("feira e parceiro vencem, e as ferramentas do CRM têm canal próprio", () => {
		expect(leadChannel({ source: "Site", eventId: 3 })).toBe("Feiras e eventos");
		expect(leadChannel({ source: null, partnerId: 1 })).toBe("Parceiros");
		expect(leadChannel({ source: "Prospecção: varejo" })).toBe("Prospecção SDR");
		expect(leadChannel({ source: "Base fria" })).toBe("Base fria");
		expect(leadChannel({ source: "RD Station" })).toBe("RD Station e e-mail");
	});

	it("origem desconhecida aparece como foi digitada", () => {
		expect(leadChannel({ source: "Rádio" })).toBe("Rádio");
		expect(leadChannel({ source: null })).toBe("Não informado");
	});
});
