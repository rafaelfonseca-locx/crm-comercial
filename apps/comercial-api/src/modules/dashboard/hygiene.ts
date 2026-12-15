import type { DealStage } from "../../lib/db.js";
import { STALLED_DAYS } from "./metrics.js";

/**
 * Higiene dos dados: quanto do pipeline em andamento está sem próximo passo (nenhuma tarefa ou reunião futura),
 * sem valor, sem mês previsto ou parado além do prazo da etapa. Se isso não é medido, o painel perde credibilidade.
 */
export type HygieneDeal = {
	id: number;
	stage: DealStage;
	amount: number;
	expectedMonth: Date | null;
	stageChangedAt: Date;
	hasNextStep: boolean;
	ownerId: string | null;
};

const DAY = 24 * 60 * 60 * 1000;
export const HYGIENE_CHECKS = ["noNextStep", "noAmount", "noExpectedMonth", "stalled"] as const;
export type HygieneCheck = (typeof HYGIENE_CHECKS)[number];

export function hygieneFlags(deal: HygieneDeal, now = new Date()): Record<HygieneCheck, boolean> {
	return {
		noNextStep: !deal.hasNextStep,
		noAmount: !(deal.amount > 0),
		noExpectedMonth: !deal.expectedMonth,
		stalled: (now.getTime() - deal.stageChangedAt.getTime()) / DAY >= STALLED_DAYS[deal.stage],
	};
}

export function hygieneSummary(deals: HygieneDeal[], now = new Date()) {
	const flagged = deals.map((d) => ({ deal: d, flags: hygieneFlags(d, now) }));
	const rate = (list: typeof flagged, check: HygieneCheck) =>
		list.length ? list.filter((f) => f.flags[check]).length / list.length : null;
	const pack = (list: typeof flagged) => ({
		open: list.length,
		noNextStep: rate(list, "noNextStep"),
		noAmount: rate(list, "noAmount"),
		noExpectedMonth: rate(list, "noExpectedMonth"),
		stalled: rate(list, "stalled"),
		/** % dos negócios sem nenhum problema */
		clean: list.length ? list.filter((f) => !Object.values(f.flags).some(Boolean)).length / list.length : null,
	});
	const owners = [...new Set(deals.map((d) => d.ownerId ?? ""))];
	return {
		total: pack(flagged),
		byOwner: owners.map((ownerId) => ({
			ownerId: ownerId || null,
			...pack(flagged.filter((f) => (f.deal.ownerId ?? "") === ownerId)),
		})),
		/** Ids por problema, para abrir a lista */
		ids: Object.fromEntries(
			HYGIENE_CHECKS.map((check) => [check, flagged.filter((f) => f.flags[check]).map((f) => f.deal.id)]),
		) as Record<HygieneCheck, number[]>,
	};
}
