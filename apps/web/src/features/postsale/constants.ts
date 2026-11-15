import type { CustomerHealth } from "@/store/api/@types/lead.types";

export const HEALTH_META: Record<
	CustomerHealth,
	{ label: string; color: "success" | "warning" | "error" | "default"; description: string }
> = {
	HEALTHY: { label: "Saudável", color: "success", description: "Usando bem, sem sinais de cancelamento" },
	ATTENTION: { label: "Atenção", color: "warning", description: "Uso baixo, dúvidas ou reclamações pontuais" },
	AT_RISK: { label: "Em risco", color: "error", description: "Sinais claros de que pode cancelar" },
	CHURNED: { label: "Cancelou", color: "default", description: "Cancelou a assinatura" },
};

export const HEALTH_ORDER: CustomerHealth[] = ["AT_RISK", "ATTENTION", "HEALTHY", "CHURNED"];

/** Mesma lista da API (apps/api/src/modules/postsale/postsale.ts). */
export const CHURN_REASONS = [
	"Preço",
	"Falta de funcionalidade",
	"Não usou o sistema",
	"Dificuldade de implantação",
	"Suporte/atendimento",
	"Escolheu concorrente",
	"Encerrou ou pausou o negócio",
	"Outro",
] as const;
