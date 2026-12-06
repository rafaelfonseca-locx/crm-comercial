import type { ProposalStatus } from "@prisma/client";

export const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
	DRAFT: "Rascunho",
	SENT: "Enviada",
	ACCEPTED: "Aceita",
	REJECTED: "Recusada",
};

/** Caminho da proposta: rascunho → enviada → aceita ou recusada. Recusada pode ser reenviada. */
const NEXT: Record<ProposalStatus, ProposalStatus[]> = {
	DRAFT: ["SENT"],
	SENT: ["ACCEPTED", "REJECTED", "DRAFT"],
	ACCEPTED: ["SENT"],
	REJECTED: ["SENT"],
};

export function canMoveProposal(from: ProposalStatus, to: ProposalStatus) {
	return from === to || NEXT[from].includes(to);
}

/** Desconto sobre a tabela, em %, com duas casas. Sem preço de tabela (sob consulta), não há desconto. */
export function discountFromList(listPrice: number | null, monthlyValue: number) {
	if (!listPrice || listPrice <= 0) return null;
	const pct = (1 - monthlyValue / listPrice) * 100;
	return Math.round(pct * 100) / 100;
}

const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Resumo da proposta para o histórico do lead. */
export function describeProposal(p: {
	plan: string;
	billingCycle: string;
	monthlyValue: number;
	discountPct: number | null;
}) {
	const cycle = p.billingCycle === "ANNUAL" ? "anual" : "mensal";
	const discount = p.discountPct && p.discountPct > 0 ? ` (${p.discountPct.toLocaleString("pt-BR")}% de desconto)` : "";
	return `${p.plan} ${cycle}, ${brl(p.monthlyValue)}/mês${discount}`;
}
