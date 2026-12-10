import type { DealStage } from "../../lib/db.js";
import { STAGE_ORDER } from "../deals/stage-rules.js";

/**
 * Cobertura de pipeline: pipeline qualificado (Apresentação em diante) dividido pela meta que falta.
 * Cobertura boa concentrada em poucas empresas é risco: por isso mostramos o peso dos maiores negócios e clientes.
 */
export type CoverageDeal = {
	id: number;
	stage: DealStage;
	amount: number;
	weighted: number;
	companyId: number;
	company: string;
};

export const QUALIFIED_FROM: DealStage = "PRESENTATION";

export function pipelineCoverage(deals: CoverageDeal[], goalRemaining: number) {
	const from = STAGE_ORDER.indexOf(QUALIFIED_FROM);
	const qualified = deals.filter((d) => STAGE_ORDER.indexOf(d.stage) >= from);
	const amount = qualified.reduce((a, d) => a + d.amount, 0);
	const weighted = qualified.reduce((a, d) => a + d.weighted, 0);
	const byCompany = new Map<number, { companyId: number; company: string; amount: number; deals: number }>();
	for (const d of qualified) {
		const row = byCompany.get(d.companyId) ?? { companyId: d.companyId, company: d.company, amount: 0, deals: 0 };
		row.amount += d.amount;
		row.deals++;
		byCompany.set(d.companyId, row);
	}
	const companies = [...byCompany.values()].sort((a, b) => b.amount - a.amount);
	const share = (top: number) => (amount ? companies.slice(0, top).reduce((a, c) => a + c.amount, 0) / amount : null);
	return {
		goalRemaining,
		qualifiedAmount: amount,
		qualifiedCount: qualified.length,
		weightedAmount: weighted,
		/** Vezes que o pipeline qualificado cobre a meta restante (referência de mercado: 3x) */
		ratio: goalRemaining > 0 ? amount / goalRemaining : null,
		weightedRatio: goalRemaining > 0 ? weighted / goalRemaining : null,
		top5Share: share(5),
		top10Share: share(10),
		topCompanies: companies.slice(0, 10).map((c) => ({ ...c, share: amount ? c.amount / amount : 0 })),
		topDeals: [...qualified].sort((a, b) => b.amount - a.amount).slice(0, 10),
	};
}
