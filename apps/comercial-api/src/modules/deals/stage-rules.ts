import type { DealStage } from "../../lib/db.js";

/** Ordem do funil (M3). Ganho e Declinado são situações, não etapas. */
export const STAGE_ORDER: DealStage[] = ["NEW_LEAD", "PRE_SERVICE", "PRESENTATION", "PROPOSAL", "CONTRACT"];

export const STAGE_LABELS: Record<DealStage, string> = {
	NEW_LEAD: "Novo lead",
	PRE_SERVICE: "Pré-atendimento",
	PRESENTATION: "Apresentação",
	PROPOSAL: "Envio de proposta",
	CONTRACT: "Contrato",
};

/** Chance padrão de fechar por etapa (%), usada na previsão ponderada. A gestão ajusta em Metas. */
export const DEFAULT_STAGE_PROBABILITIES: Record<DealStage, number> = {
	NEW_LEAD: 5,
	PRE_SERVICE: 10,
	PRESENTATION: 25,
	PROPOSAL: 50,
	CONTRACT: 80,
};

export type DealSnapshot = {
	stage: DealStage;
	company: { cnpj: string | null };
	contact: { name: string; phone: string | null; birthday: Date | string | null } | null;
	proposalCount: number;
	/** Valor estimado e mês previsto: exigidos a partir do Envio de proposta (alimentam a previsão). */
	amount?: number | string | { toString(): string } | null;
	expectedMonth?: Date | string | null;
};

/**
 * Campos obrigatórios por etapa (M4), combinados na reunião de 30/11:
 * - sair do Pré-atendimento: contato com nome, telefone e data de aniversário;
 * - entrar em Envio de proposta: CNPJ da empresa, valor estimado e mês previsto de fechamento;
 * - entrar em Contrato ou marcar como ganho: CNPJ e o arquivo da última proposta.
 * Devolve a lista do que falta (vazia = pode avançar).
 */
export function missingFor(target: DealStage | "WON", deal: DealSnapshot): string[] {
	const targetIndex = target === "WON" ? STAGE_ORDER.length : STAGE_ORDER.indexOf(target);
	const missing: string[] = [];
	if (targetIndex > STAGE_ORDER.indexOf("PRE_SERVICE")) {
		if (!deal.contact) missing.push("Contato principal");
		else {
			if (!deal.contact.name.trim()) missing.push("Nome do contato");
			if (!deal.contact.phone?.trim()) missing.push("Telefone do contato");
			if (!deal.contact.birthday) missing.push("Aniversário do contato");
		}
	}
	if (targetIndex >= STAGE_ORDER.indexOf("PROPOSAL")) {
		if (!deal.company.cnpj) missing.push("CNPJ da empresa");
		if (deal.amount !== undefined && !(Number(String(deal.amount ?? 0)) > 0)) missing.push("Valor estimado");
		if (deal.expectedMonth === null) missing.push("Mês previsto de fechamento");
	}
	if (targetIndex >= STAGE_ORDER.indexOf("CONTRACT") && deal.proposalCount === 0) missing.push("Arquivo da proposta");
	return missing;
}

/** Valida CNPJ (só dígitos, 14, com dígitos verificadores). */
export function isValidCnpj(value: string) {
	const digits = value.replace(/\D/g, "");
	if (digits.length !== 14 || /^(\d)\1+$/.test(digits)) return false;
	const calc = (length: number) => {
		const weights = length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
		const sum = weights.reduce((acc, w, i) => acc + Number(digits[i]) * w, 0);
		const rest = sum % 11;
		return rest < 2 ? 0 : 11 - rest;
	};
	return calc(12) === Number(digits[12]) && calc(13) === Number(digits[13]);
}
