import { describe, expect, it, vi } from "vitest";

vi.mock("../../lib/prisma.js", () => ({ prisma: {} }));

const { rdFunnelFor, rdReFieldsFor, rdReTagsFor, rdSituationFor } = await import("./rdstation.api.js");

describe("rdFunnelFor", () => {
	it("leva a etapa do CRM para o funil do RD", () => {
		expect(rdFunnelFor({ stage: "NEW", status: "OPEN" })).toEqual({ lifecycle_stage: "Lead", opportunity: false });
		expect(rdFunnelFor({ stage: "QUALIFICATION", status: "OPEN" })).toEqual({
			lifecycle_stage: "Lead",
			opportunity: false,
		});
		expect(rdFunnelFor({ stage: "MEETING", status: "OPEN" })).toEqual({
			lifecycle_stage: "Qualified Lead",
			opportunity: true,
		});
		expect(rdFunnelFor({ stage: "TRIAL", status: "OPEN" })).toEqual({
			lifecycle_stage: "Qualified Lead",
			opportunity: true,
		});
		expect(rdFunnelFor({ stage: "CLOSING", status: "WON" })).toEqual({ lifecycle_stage: "Client", opportunity: true });
		expect(rdFunnelFor({ stage: "CLOSING", status: "LOST" })).toEqual({ lifecycle_stage: "Lead", opportunity: false });
		expect(rdFunnelFor({ stage: "TRIAL", status: "NURTURING" })).toEqual({
			lifecycle_stage: "Lead",
			opportunity: false,
		});
	});
});

describe("situação do lead no RD", () => {
	it("separa nutrição, perda, trial, cliente e ex-cliente", () => {
		expect(rdSituationFor({ stage: "MEETING", status: "NURTURING", lostReason: null })).toBe("nutricao");
		expect(rdSituationFor({ stage: "CLOSING", status: "LOST", lostReason: "Preço" })).toBe("perdido");
		expect(rdSituationFor({ stage: "TRIAL", status: "OPEN", lostReason: null })).toBe("trial");
		expect(rdSituationFor({ stage: "NEW", status: "OPEN", lostReason: null })).toBe("em-andamento");
		expect(rdSituationFor({ stage: "CLOSING", status: "WON", lostReason: null, health: "CHURNED" })).toBe("ex-cliente");
	});

	it("manda o motivo da perda e o plano no ganho", () => {
		expect(rdReTagsFor({ stage: "CLOSING", status: "LOST", lostReason: "Preço alto" })).toEqual([
			"crm-re-perdido",
			"crm-re-perdido-preco-alto",
		]);
		expect(rdReTagsFor({ stage: "CLOSING", status: "WON", lostReason: null, plan: "Pro" })).toEqual([
			"crm-re-cliente",
			"crm-re-plano-pro",
		]);
		expect(rdReFieldsFor({ stage: "CLOSING", status: "LOST", lostReason: "Preço", plan: null })).toEqual({
			cf_situacao_crm_re: "perdido",
			cf_situacao_crm_re_motivo: "Preço",
			cf_situacao_crm_re_plano: "",
		});
	});
});
