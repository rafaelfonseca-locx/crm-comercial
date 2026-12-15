import type {
	ActivityType,
	CustomerType,
	DealStage,
	DealStatus,
	DeclineReason,
	MeetingChannel,
	MeetingKind,
	ProposalStatus,
	Role,
	Temperature,
} from "@/store/api/types";

export const STAGE_ORDER: DealStage[] = ["NEW_LEAD", "PRE_SERVICE", "PRESENTATION", "PROPOSAL", "CONTRACT"];

export const STAGE_META: Record<DealStage, { label: string; color: string; hint: string }> = {
	NEW_LEAD: { label: "Novo lead", color: "#78909C", hint: "Empresa e serviço identificados, ainda sem contato." },
	PRE_SERVICE: {
		label: "Pré-atendimento",
		color: "#0288D1",
		hint: "Primeiro contato. Para sair: nome, telefone e aniversário do contato.",
	},
	PRESENTATION: { label: "Apresentação", color: "#7B1FA2", hint: "Reunião de apresentação do serviço." },
	PROPOSAL: {
		label: "Envio de proposta",
		color: "#F2B705",
		hint: "Exige CNPJ. Anexe a proposta e marque como enviada (vale 30 dias).",
	},
	CONTRACT: { label: "Contrato", color: "#2E7D32", hint: "Minuta e assinatura. Exige CNPJ e o arquivo da proposta." },
};

/** Dias na mesma etapa a partir dos quais o negócio é considerado parado (espelha STALLED_DAYS da API). */
export const STALLED_DAYS: Record<DealStage, number> = {
	NEW_LEAD: 3,
	PRE_SERVICE: 7,
	PRESENTATION: 14,
	PROPOSAL: 14,
	CONTRACT: 10,
};

export const STATUS_META: Record<DealStatus, { label: string; color: "default" | "warning" | "success" | "error" }> = {
	OPEN: { label: "Em andamento", color: "default" },
	STAND_BY: { label: "Stand by", color: "warning" },
	WON: { label: "Ganho", color: "success" },
	DECLINED: { label: "Declinado", color: "error" },
};

export const TEMPERATURE_META: Record<Temperature, { label: string; color: string }> = {
	COLD: { label: "Frio", color: "#0288D1" },
	WARM: { label: "Morno", color: "#F57C00" },
	HOT: { label: "Quente", color: "#D32F2F" },
};

export const CUSTOMER_TYPE_LABELS: Record<CustomerType, string> = { NEW: "Novo", RETURNING: "Retomada" };

export const DECLINE_LABELS: Record<DeclineReason, string> = {
	PRICE: "Preço",
	NO_BUDGET: "Sem orçamento",
	COMPETITOR: "Fechou com concorrente",
	NO_RESPONSE: "Sem retorno do cliente",
	TIMING: "Momento errado",
	NOT_FIT: "Sem fit com o serviço",
	INTERNAL_SOLUTION: "Resolveu internamente",
	OTHER: "Outro",
};

export const ACTIVITY_LABELS: Record<ActivityType, string> = {
	NOTE: "Anotação",
	CALL: "Ligação",
	EMAIL: "E-mail",
	WHATSAPP: "WhatsApp",
	MEETING: "Reunião",
	FOLLOW_UP: "Retorno",
	TASK: "Tarefa",
	STAGE_CHANGE: "Etapa",
	SYSTEM: "Sistema",
};

export const MEETING_CHANNEL_LABELS: Record<MeetingChannel, string> = { ONLINE: "Online", IN_PERSON: "Presencial" };
export const MEETING_KIND_LABELS: Record<MeetingKind, string> = {
	PRESENTATION: "Apresentação",
	ALIGNMENT: "Alinhamento",
	NEGOTIATION: "Negociação",
	KICKOFF: "Kickoff",
	FOLLOW_UP: "Acompanhamento",
	OTHER: "Outra",
};

export const PROPOSAL_STATUS_META: Record<
	ProposalStatus,
	{ label: string; color: "default" | "info" | "success" | "error" }
> = {
	DRAFT: { label: "Rascunho", color: "default" },
	SENT: { label: "Enviada", color: "info" },
	ACCEPTED: { label: "Aceita", color: "success" },
	REJECTED: { label: "Recusada", color: "error" },
};

export const ROLE_LABELS: Record<Role, string> = {
	ADMIN: "Administrador",
	DIRECTOR: "Diretoria",
	MANAGER: "Gestor",
	EXECUTIVE: "Executivo",
	SDR: "SDR",
	ASSISTANT: "Assistente",
	LEGAL: "Jurídico",
};

export const MANAGER_ROLES: Role[] = ["ADMIN", "DIRECTOR", "MANAGER"];
