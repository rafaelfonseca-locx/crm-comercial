import type { ContractFarol, ContractStage, DocumentKind } from "@/store/api/types";

export const CONTRACT_STAGE_ORDER: ContractStage[] = [
	"INITIAL_REVIEW",
	"CLAUSE_REVIEW",
	"AWAITING_CLIENT",
	"AWAITING_LOCX",
	"SIGNED",
	"DECLINED",
];

export const CONTRACT_STAGE_META: Record<ContractStage, { label: string; short: string; color: string; hint: string }> =
	{
		INITIAL_REVIEW: {
			label: "Revisão inicial",
			short: "Revisão inicial",
			color: "#78909C",
			hint: "Minuta pedida, jurídico elaborando.",
		},
		CLAUSE_REVIEW: {
			label: "Revisão de cláusulas",
			short: "Cláusulas",
			color: "#7B1FA2",
			hint: "Cliente revisando ou pedindo ajustes.",
		},
		AWAITING_CLIENT: {
			label: "Aguardando assinatura do cliente",
			short: "Assinatura cliente",
			color: "#0288D1",
			hint: "Enviado para assinatura do cliente.",
		},
		AWAITING_LOCX: {
			label: "Aguardando assinatura da LocX",
			short: "Assinatura LocX",
			color: "#F2B705",
			hint: "Cliente assinou; falta a assinatura da LocX.",
		},
		SIGNED: { label: "Assinado", short: "Assinado", color: "#2E7D32", hint: "Exige o contrato assinado anexado." },
		DECLINED: { label: "Declinou", short: "Declinou", color: "#D32F2F", hint: "Encerrado sem assinatura." },
	};

export const FAROL_META: Record<ContractFarol, { label: string; color: string }> = {
	ON_TIME: { label: "No prazo", color: "#2E7D32" },
	ATTENTION: { label: "Atenção", color: "#F57C00" },
	LATE: { label: "Atrasado", color: "#D32F2F" },
	CLOSED: { label: "Encerrado", color: "#9E9E9E" },
};

export const DOCUMENT_KIND_LABELS: Record<DocumentKind, string> = {
	SOCIAL_CONTRACT: "Contrato social",
	DRAFT: "Minuta",
	SIGNED_CONTRACT: "Contrato assinado",
	OTHER: "Outro",
};
