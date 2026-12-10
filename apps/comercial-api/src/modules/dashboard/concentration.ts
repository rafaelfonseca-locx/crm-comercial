/**
 * Concentração de receita (peso dos maiores clientes) e retenção/expansão da base nos últimos 12 meses
 * contra os 12 anteriores. Receita = valor dos negócios ganhos no período.
 */
export type ConcentrationWin = { companyId: number; company: string; amount: number; wonAt: Date };

export function concentrationInsights(
	wins: ConcentrationWin[],
	current: { start: Date; end: Date },
	previous: { start: Date; end: Date },
	canceledCompanyIds: Set<number>,
) {
	const within = (d: Date, r: { start: Date; end: Date }) => d >= r.start && d < r.end;
	const now = wins.filter((w) => within(w.wonAt, current));
	const before = wins.filter((w) => within(w.wonAt, previous));
	const firstWin = new Map<number, Date>();
	for (const w of wins) {
		const f = firstWin.get(w.companyId);
		if (!f || w.wonAt < f) firstWin.set(w.companyId, w.wonAt);
	}
	const byCompany = new Map<number, { companyId: number; company: string; amount: number; deals: number }>();
	for (const w of now) {
		const row = byCompany.get(w.companyId) ?? { companyId: w.companyId, company: w.company, amount: 0, deals: 0 };
		row.amount += w.amount;
		row.deals++;
		byCompany.set(w.companyId, row);
	}
	const total = now.reduce((a, w) => a + w.amount, 0);
	const ranked = [...byCompany.values()].sort((a, b) => b.amount - a.amount);
	const share = (top: number) => (total ? ranked.slice(0, top).reduce((a, c) => a + c.amount, 0) / total : null);
	// Expansão: receita de quem já era cliente antes do período; novos: primeira compra dentro do período
	const existing = now.filter((w) => (firstWin.get(w.companyId) as Date) < current.start);
	const previousClients = new Set(before.map((w) => w.companyId));
	const retained = [...previousClients].filter((id) => byCompany.has(id) || !canceledCompanyIds.has(id));
	return {
		total,
		clients: ranked.length,
		top1Share: share(1),
		top5Share: share(5),
		top10Share: share(10),
		topClients: ranked.slice(0, 10).map((c) => ({ ...c, share: total ? c.amount / total : 0 })),
		newRevenue: total - existing.reduce((a, w) => a + w.amount, 0),
		expansionRevenue: existing.reduce((a, w) => a + w.amount, 0),
		previousClients: previousClients.size,
		/** Clientes do período anterior que não cancelaram (ou compraram de novo) */
		retention: previousClients.size ? retained.length / previousClients.size : null,
		/** Clientes do período anterior que compraram de novo agora */
		repurchase: previousClients.size
			? [...previousClients].filter((id) => byCompany.has(id)).length / previousClients.size
			: null,
		canceled: [...previousClients].filter((id) => canceledCompanyIds.has(id)).length,
	};
}
