import type { AttemptChannel, AttemptOutcome, CustomerHealth, ProspectStatus } from "@/store/api/types";

export const HEALTH_META: Record<CustomerHealth, { label: string; color: string; hint: string }> = {
	HEALTHY: { label: "Saudável", color: "#16a34a", hint: "Usa bem o serviço e está satisfeito" },
	ADEQUATE_USE: { label: "Uso adequado", color: "#0ea5e9", hint: "Usa o combinado, sem sinais de risco" },
	ATTENTION: { label: "Atenção", color: "#f59e0b", hint: "Uso caiu, reclamações ou atraso de pagamento" },
	AT_RISK: { label: "Em risco", color: "#dc2626", hint: "Pode cancelar: plano de ação urgente" },
	CANCELED: { label: "Cancelado", color: "#6b7280", hint: "Encerrou a relação" },
};
export const HEALTH_ORDER: CustomerHealth[] = ["HEALTHY", "ADEQUATE_USE", "ATTENTION", "AT_RISK", "CANCELED"];

export const PROSPECT_STATUS_META: Record<ProspectStatus, { label: string; color: string }> = {
	NEW: { label: "A contatar", color: "#64748b" },
	CONTACTING: { label: "Em contato", color: "#0ea5e9" },
	QUALIFIED: { label: "Qualificado", color: "#16a34a" },
	HANDED_OFF: { label: "Passado ao executivo", color: "#7c3aed" },
	DISCARDED: { label: "Descartado", color: "#9ca3af" },
};
export const PROSPECT_STATUS_ORDER: ProspectStatus[] = ["NEW", "CONTACTING", "QUALIFIED", "HANDED_OFF", "DISCARDED"];

export const CHANNEL_LABELS: Record<AttemptChannel, string> = {
	CALL: "Ligação",
	WHATSAPP: "WhatsApp",
	EMAIL: "E-mail",
	LINKEDIN: "LinkedIn",
	VISIT: "Visita",
	EVENT: "Evento",
	OTHER: "Outro",
};

export const OUTCOME_LABELS: Record<AttemptOutcome, string> = {
	NO_ANSWER: "Não atendeu",
	CALL_BACK: "Pediu retorno",
	INTERESTED: "Tem interesse",
	NOT_INTERESTED: "Sem interesse",
	WRONG_CONTACT: "Contato errado",
	MEETING_SET: "Reunião marcada",
};

export const toOptions = <K extends string>(labels: Record<K, string>) =>
	(Object.keys(labels) as K[]).map((value) => ({ value, label: labels[value] }));
