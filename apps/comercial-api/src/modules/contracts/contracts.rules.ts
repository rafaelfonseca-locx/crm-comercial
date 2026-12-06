import type { ContractStage } from "../../lib/db.js";

/** Esteira de contratos e assinaturas (M9), na ordem. */
export const CONTRACT_STAGE_ORDER: ContractStage[] = [
	"INITIAL_REVIEW",
	"CLAUSE_REVIEW",
	"AWAITING_CLIENT",
	"AWAITING_LOCX",
	"SIGNED",
	"DECLINED",
];

export const CONTRACT_STAGE_LABELS: Record<ContractStage, string> = {
	INITIAL_REVIEW: "Revisão inicial",
	CLAUSE_REVIEW: "Revisão de cláusulas",
	AWAITING_CLIENT: "Aguardando assinatura do cliente",
	AWAITING_LOCX: "Aguardando assinatura da LocX",
	SIGNED: "Assinado",
	DECLINED: "Declinou",
};

export const CLOSED_CONTRACT_STAGES: ContractStage[] = ["SIGNED", "DECLINED"];
export const AWAITING_SIGNATURE: ContractStage[] = ["AWAITING_CLIENT", "AWAITING_LOCX"];

export const SIGNATURE_PLATFORMS = [
	"D4Sign",
	"DocuSign",
	"Clicksign",
	"Plataforma do cliente",
	"Assinatura física",
	"Não definido",
];
export const DOCUMENT_TYPES = ["Contrato", "Aditivo", "Distrato", "Proposta assinada", "Termo de confidencialidade"];

export type ContractFarol = "ON_TIME" | "ATTENTION" | "LATE" | "CLOSED";

const DAY = 24 * 60 * 60 * 1000;
export const daysIn = (since: Date, now = new Date()) =>
	Math.max(0, Math.floor((now.getTime() - since.getTime()) / DAY));

/** Farol de prioridade: dias parado na etapa atual. */
export function contractFarol(
	contract: { stage: ContractStage; stageChangedAt: Date },
	limits: { attentionDays: number; lateDays: number },
	now = new Date(),
): ContractFarol {
	if (CLOSED_CONTRACT_STAGES.includes(contract.stage)) return "CLOSED";
	const days = daysIn(contract.stageChangedAt, now);
	if (days >= limits.lateDays) return "LATE";
	if (days >= limits.attentionDays) return "ATTENTION";
	return "ON_TIME";
}

const normalize = (text: string) =>
	text
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase()
		.trim();

/** Traduz o status da planilha de assinaturas para a etapa da esteira. */
export function stageFromSheet(status: string, detail = ""): ContractStage | null {
	const s = normalize(status);
	const d = normalize(detail);
	if (s.startsWith("assinad")) return "SIGNED";
	if (s.startsWith("declin") || s.startsWith("encerr") || s.startsWith("cancel")) return "DECLINED";
	// O status detalhado diz em que ponto da esteira o contrato está
	for (const text of [d, s]) {
		if (!text) continue;
		if (text.includes("assinatura") && text.includes("locx")) return "AWAITING_LOCX";
		if (text.includes("assinatura") || text.includes("retorno do cliente")) return "AWAITING_CLIENT";
		if (text.includes("clausula") || text.includes("minuta") || text.includes("ajuste")) return "CLAUSE_REVIEW";
		if (text.includes("revis") || text.includes("elabora") || text.includes("juridico") || text.includes("inicial"))
			return "INITIAL_REVIEW";
	}
	if (s.startsWith("pendente") || s.startsWith("stand")) return "INITIAL_REVIEW";
	return null;
}

/** Assunto padronizado do pedido de minuta ao jurídico. */
export function draftSubject(input: { company: string; cnpj: string | null; service: string }) {
	const cnpj = input.cnpj ? formatCnpj(input.cnpj) : "sem CNPJ";
	return `[Minuta] ${input.company} | CNPJ ${cnpj} | ${input.service}`;
}

export function formatCnpj(digits: string) {
	const d = digits.replace(/\D/g, "");
	if (d.length !== 14) return digits;
	return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}
