import type { LeadStage } from "@prisma/client";

/** Ordem do funil: avançar confere as travas; voltar é livre. */
export const STAGE_ORDER: LeadStage[] = ["NEW", "QUALIFICATION", "MEETING", "TRIAL", "CLOSING"];

export type GateFacts = {
	firstContactAt: Date | null;
	meetings: number;
	hasTrial: boolean;
	plan: string | null;
	estimatedValue: number | null;
	sentProposals: number;
};

/**
 * O que falta para o lead entrar na etapa. Vale para quem arrasta o card ou muda a etapa na mão;
 * os fluxos que já cumprem a trava (agendar reunião, iniciar trial) movem o lead sozinhos.
 */
export function missingForStage(from: LeadStage, to: LeadStage, facts: GateFacts): string[] {
	if (STAGE_ORDER.indexOf(to) <= STAGE_ORDER.indexOf(from)) return [];
	const missing: string[] = [];
	// Só as etapas que o lead ainda não passou: quem já está em Reunião não volta a ser cobrado do primeiro contato
	const reaches = (stage: LeadStage) =>
		STAGE_ORDER.indexOf(stage) > STAGE_ORDER.indexOf(from) && STAGE_ORDER.indexOf(to) >= STAGE_ORDER.indexOf(stage);
	if (reaches("QUALIFICATION") && !facts.firstContactAt) {
		missing.push("Registre o primeiro contato (ligação, WhatsApp ou e-mail)");
	}
	if (reaches("MEETING") && facts.meetings === 0) missing.push("Agende a reunião de demonstração");
	if (reaches("TRIAL") && !facts.hasTrial) missing.push("Inicie o trial");
	if (reaches("CLOSING") && facts.sentProposals === 0 && (!facts.plan || !facts.estimatedValue)) {
		missing.push("Informe o plano e o valor estimado (ou registre a proposta enviada)");
	}
	return missing;
}
