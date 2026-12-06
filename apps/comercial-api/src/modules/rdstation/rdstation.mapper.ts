import type { DealStage, DealStatus, DeclineReason } from "../../lib/db.js";

/**
 * Como cada negócio aparece no RD Station Marketing.
 * O campo personalizado guarda a situação atual (para segmentar e disparar fluxos);
 * as tags ficam como histórico (o RD não remove tags pela API).
 */
export type RdDealSnapshot = {
	stage: DealStage;
	status: DealStatus;
	declineReason: DeclineReason | null;
	serviceName: string;
};

export const RD_SITUATION = {
	OPEN: "em-andamento",
	STAND_BY: "nutricao",
	WON: "cliente",
	DECLINED: "declinado",
} as const satisfies Record<DealStatus, string>;

export const RD_DECLINE_SLUG: Record<DeclineReason, string> = {
	PRICE: "preco",
	NO_BUDGET: "sem-orcamento",
	COMPETITOR: "concorrente",
	NO_RESPONSE: "sem-retorno",
	TIMING: "momento",
	NOT_FIT: "sem-fit",
	INTERNAL_SOLUTION: "solucao-interna",
	OTHER: "outro",
};

/** Motivo enviado no evento de perda (mesmos nomes da tela). */
export const RD_DECLINE_LABEL: Record<DeclineReason, string> = {
	PRICE: "Preço",
	NO_BUDGET: "Sem orçamento",
	COMPETITOR: "Fechou com concorrente",
	NO_RESPONSE: "Sem retorno do cliente",
	TIMING: "Momento errado",
	NOT_FIT: "Sem fit com o serviço",
	INTERNAL_SOLUTION: "Resolveu internamente",
	OTHER: "Outro",
};

const ADVANCED: DealStage[] = ["PRESENTATION", "PROPOSAL", "CONTRACT"];

export const slug = (text: string) =>
	text
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "")
		.slice(0, 40);

/** Etapa do funil do RD: cliente no ganho, lead em nutrição/declinado, lead qualificado a partir da apresentação. */
export function rdFunnelFor(deal: Pick<RdDealSnapshot, "stage" | "status">) {
	if (deal.status === "WON") return { lifecycle_stage: "Client", opportunity: true };
	if (deal.status === "STAND_BY" || deal.status === "DECLINED") return { lifecycle_stage: "Lead", opportunity: false };
	if (ADVANCED.includes(deal.stage)) return { lifecycle_stage: "Qualified Lead", opportunity: true };
	return { lifecycle_stage: "Lead", opportunity: false };
}

/** Tags do RD: separam nutrição (stand by) de declinado (com motivo). */
export function rdTagsFor(deal: RdDealSnapshot) {
	const service = slug(deal.serviceName);
	const tags = [`crm-comercial-${RD_SITUATION[deal.status]}`, `crm-comercial-${service}`];
	if (deal.status === "STAND_BY") tags.push(`crm-comercial-nutricao-${service}`);
	if (deal.status === "DECLINED")
		tags.push(`crm-comercial-declinado-${RD_DECLINE_SLUG[deal.declineReason ?? "OTHER"]}`);
	return tags;
}

/** Campos personalizados enviados ao contato (situação, motivo e serviço). */
export function rdFieldsFor(deal: RdDealSnapshot, statusField: string) {
	return {
		[statusField]: RD_SITUATION[deal.status],
		[`${statusField}_motivo`]: deal.status === "DECLINED" ? RD_DECLINE_SLUG[deal.declineReason ?? "OTHER"] : "",
		[`${statusField}_servico`]: deal.serviceName,
	};
}
