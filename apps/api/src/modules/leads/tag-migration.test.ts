import { describe, expect, it } from "vitest";
import { featureFromTag, planTagMigration } from "./tag-migration.js";

const base = { tags: [], status: "OPEN", campaignId: null, requestedFeatures: [], howArrived: null };

describe("featureFromTag", () => {
	it("mapeia as funcionalidades conhecidas", () => {
		expect(featureFromTag("pedido:nota-fiscal")).toBe("Nota fiscal");
		expect(featureFromTag("pedido:whatsapp")).toBe("Integração com WhatsApp");
		expect(featureFromTag("pedido:gestao-obras")).toBe("Gestão de obras");
		expect(featureFromTag("pedido:limite-ia")).toBe("Limite de IA por plano");
	});
	it("mantém as demais como texto legível", () => {
		expect(featureFromTag("pedido:app-mobile")).toBe("App mobile");
		expect(featureFromTag("pedido:")).toBeNull();
	});
});

describe("planTagMigration", () => {
	it("ignora lead sem tags do plano", () => {
		expect(planTagMigration({ ...base, tags: ["vip"] })).toBeNull();
	});

	it("converte todas as tags do plano e mantém as outras", () => {
		const result = planTagMigration({
			...base,
			tags: ["vip", "pedido:nota-fiscal", "black-friday", "nutricao", "indicacao-paulo"],
		});
		expect(result?.tags).toEqual(["vip"]);
		expect(result?.requestedFeatures).toEqual(["Nota fiscal"]);
		expect(result?.setCampaign).toBe(true);
		expect(result?.toNurturing).toBe(true);
		expect(result?.internalReferral).toEqual({ howArrived: "INTERNAL_REFERRAL", howArrivedDetail: "Paulo" });
	});

	it("não sobrescreve o que já foi preenchido", () => {
		const result = planTagMigration({
			tags: ["pedido:whatsapp", "black-friday", "nutricao", "indicacao-paulo"],
			status: "LOST",
			campaignId: 3,
			requestedFeatures: ["Integração com WhatsApp"],
			howArrived: "INSTAGRAM",
		});
		expect(result).toMatchObject({ tags: [] });
		expect(result?.requestedFeatures).toBeUndefined();
		expect(result?.setCampaign).toBeUndefined();
		expect(result?.toNurturing).toBeUndefined();
		expect(result?.internalReferral).toBeUndefined();
	});
});
