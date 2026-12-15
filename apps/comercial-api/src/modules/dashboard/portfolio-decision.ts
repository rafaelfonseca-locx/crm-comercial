/**
 * Leitura para a decisão de portfólio, por serviço:
 * - Escalar: cresce e converte bem (acima da mediana);
 * - Apostar: pouco histórico, mas com pipeline relevante;
 * - Repensar: caiu contra o ano anterior e converte mal, ou margem negativa;
 * - Manter: o resto.
 * É uma sugestão para a conversa, não uma regra.
 */
export type PortfolioInput = {
	serviceId: number;
	amount: number;
	prevAmount: number;
	winRate: number | null;
	won: number;
	openAmount: number;
	marginPercent: number | null;
};
export type PortfolioDecision = "SCALE" | "BET" | "RETHINK" | "KEEP";

const median = (values: number[]) => {
	if (!values.length) return 0;
	const s = [...values].sort((a, b) => a - b);
	const mid = Math.floor(s.length / 2);
	return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

export function portfolioDecisions(rows: PortfolioInput[]) {
	const winMedian = median(rows.map((r) => r.winRate).filter((r): r is number => r !== null));
	const pipeMedian = median(rows.map((r) => r.openAmount));
	return new Map(
		rows.map((r) => {
			const growth = r.prevAmount > 0 ? (r.amount - r.prevAmount) / r.prevAmount : null;
			let decision: PortfolioDecision = "KEEP";
			let reason = "Estável";
			if (r.marginPercent !== null && r.marginPercent < 0) {
				decision = "RETHINK";
				reason = "Margem negativa";
			} else if (r.won < 3 && r.openAmount > 0 && r.openAmount >= pipeMedian) {
				decision = "BET";
				reason = "Pouco histórico e pipeline relevante";
			} else if ((growth ?? 0) > 0 && (r.winRate ?? 0) >= winMedian) {
				decision = "SCALE";
				reason = "Cresce e converte acima da mediana";
			} else if (growth !== null && growth < 0 && (r.winRate ?? 0) < winMedian) {
				decision = "RETHINK";
				reason = "Caiu contra o ano anterior e converte abaixo da mediana";
			}
			return [r.serviceId, { decision, reason, growth }] as const;
		}),
	);
}
