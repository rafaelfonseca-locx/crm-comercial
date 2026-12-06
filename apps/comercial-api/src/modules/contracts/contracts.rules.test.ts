import { describe, expect, it } from "vitest";
import { contractFarol, draftSubject, stageFromSheet } from "./contracts.rules.js";

const limits = { attentionDays: 5, lateDays: 10 };
const ago = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000 - 1000);

describe("esteira de contratos", () => {
	it("farol pelos dias parado na etapa", () => {
		expect(contractFarol({ stage: "CLAUSE_REVIEW", stageChangedAt: ago(1) }, limits)).toBe("ON_TIME");
		expect(contractFarol({ stage: "CLAUSE_REVIEW", stageChangedAt: ago(6) }, limits)).toBe("ATTENTION");
		expect(contractFarol({ stage: "AWAITING_CLIENT", stageChangedAt: ago(12) }, limits)).toBe("LATE");
		expect(contractFarol({ stage: "SIGNED", stageChangedAt: ago(40) }, limits)).toBe("CLOSED");
	});

	it("traduz os status da planilha de assinaturas", () => {
		expect(stageFromSheet("Assinado ")).toBe("SIGNED");
		expect(stageFromSheet("Declinado ")).toBe("DECLINED");
		expect(stageFromSheet("Encerrado ")).toBe("DECLINED");
		expect(stageFromSheet("Em validação das cláusulas")).toBe("CLAUSE_REVIEW");
		expect(stageFromSheet("Em assinatura", "Sem retorno do cliente")).toBe("AWAITING_CLIENT");
		expect(stageFromSheet("Pendente", "Aguardando assinatura cliente")).toBe("AWAITING_CLIENT");
		expect(stageFromSheet("Declinou", "")).toBe("DECLINED");
		expect(stageFromSheet("Stand by", "Em revisão de cláusulas")).toBe("CLAUSE_REVIEW");
		expect(stageFromSheet("Pendente", "Aguardando assinatura LocX")).toBe("AWAITING_LOCX");
		expect(stageFromSheet("Em revisão pelo jurídico")).toBe("INITIAL_REVIEW");
		expect(stageFromSheet("qualquer coisa")).toBeNull();
	});

	it("assunto padronizado do pedido de minuta", () => {
		expect(draftSubject({ company: "Empresa X", cnpj: "11222333000181", service: "Renegociação" })).toBe(
			"[Minuta] Empresa X | CNPJ 11.222.333/0001-81 | Renegociação",
		);
	});
});
