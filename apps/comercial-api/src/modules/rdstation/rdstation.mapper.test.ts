import { describe, expect, it } from "vitest";
import { rdFieldsFor, rdFunnelFor, rdTagsFor, slug } from "./rdstation.mapper.js";

const base = {
	stage: "NEW_LEAD" as const,
	status: "OPEN" as const,
	declineReason: null,
	serviceName: "Recovery Audit",
};

describe("mapeamento para o RD Station", () => {
	it("separa nutrição (stand by) de declinado com motivo", () => {
		expect(rdTagsFor({ ...base, status: "STAND_BY" })).toEqual([
			"crm-comercial-nutricao",
			"crm-comercial-recovery-audit",
			"crm-comercial-nutricao-recovery-audit",
		]);
		expect(rdTagsFor({ ...base, status: "DECLINED", declineReason: "PRICE" })).toContain(
			"crm-comercial-declinado-preco",
		);
	});

	it("leva a situação, o motivo e o serviço para os campos personalizados", () => {
		expect(rdFieldsFor({ ...base, status: "DECLINED", declineReason: "COMPETITOR" }, "cf_situacao")).toEqual({
			cf_situacao: "declinado",
			cf_situacao_motivo: "concorrente",
			cf_situacao_servico: "Recovery Audit",
		});
		expect(rdFieldsFor({ ...base, status: "WON" }, "cf_situacao").cf_situacao_motivo).toBe("");
	});

	it("define a etapa do funil do RD", () => {
		expect(rdFunnelFor({ stage: "PROPOSAL", status: "OPEN" })).toEqual({
			lifecycle_stage: "Qualified Lead",
			opportunity: true,
		});
		expect(rdFunnelFor({ stage: "PROPOSAL", status: "STAND_BY" }).lifecycle_stage).toBe("Lead");
		expect(rdFunnelFor({ stage: "NEW_LEAD", status: "WON" }).lifecycle_stage).toBe("Client");
	});

	it("gera identificadores simples", () => {
		expect(slug("Laudos & Avaliações")).toBe("laudos-avaliacoes");
	});
});
