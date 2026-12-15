/**
 * Eficiência de aquisição: custo por canal, CAC, payback e retorno de produto novo.
 * Custos vêm dos investimentos lançados (mês, tipo, canal, produto) e dos custos das feiras.
 * Receita vem dos negócios ganhos (canal de origem, produto, valor e receita mensal).
 */
export type AcqInvestment = { month: string; kind: string; channel: string; serviceId: number | null; amount: number };
export type AcqWin = {
	month: string;
	channel: string;
	serviceId: number;
	amount: number;
	/** Receita mensal do cliente: mensalidade, ou o valor do negócio espalhado em 12 meses */
	monthlyRevenue: number;
	/** Cliente novo (primeira compra) ou da base */
	isNewClient: boolean;
};
export type AcqService = { id: number; name: string; marginPercent: number | null };

const round = (n: number | null, digits = 1) => (n === null ? null : Math.round(n * 10 ** digits) / 10 ** digits);

export function acquisitionInsights(
	investments: AcqInvestment[],
	wins: AcqWin[],
	services: AcqService[],
	months: string[],
) {
	const inPeriod = (m: string) => months.includes(m);
	const inv = investments.filter((i) => inPeriod(i.month));
	const won = wins.filter((w) => inPeriod(w.month));
	const newClients = won.filter((w) => w.isNewClient);
	const cost = inv.reduce((a, i) => a + i.amount, 0);
	const acquisitionCost = inv.filter((i) => i.kind !== "PRODUCT").reduce((a, i) => a + i.amount, 0);
	const avgMonthly = newClients.length ? newClients.reduce((a, w) => a + w.monthlyRevenue, 0) / newClients.length : 0;
	const cac = newClients.length ? acquisitionCost / newClients.length : null;
	const channels = [...new Set([...inv.map((i) => i.channel).filter(Boolean), ...won.map((w) => w.channel)])];
	const byChannel = channels
		.map((channel) => {
			const c = inv.filter((i) => i.channel === channel).reduce((a, i) => a + i.amount, 0);
			const list = won.filter((w) => w.channel === channel);
			const fresh = list.filter((w) => w.isNewClient);
			const revenue = list.reduce((a, w) => a + w.amount, 0);
			return {
				channel,
				cost: c,
				wins: list.length,
				newClients: fresh.length,
				revenue,
				cac: c > 0 && fresh.length ? c / fresh.length : null,
				/** Receita ganha para cada R$ 1 investido no canal */
				roi: c > 0 ? revenue / c : null,
			};
		})
		.sort((a, b) => b.revenue - a.revenue || b.cost - a.cost);
	// Produto: investimento acumulado (todo o histórico lançado) x receita e margem acumuladas
	const byProduct = services
		.map((s) => {
			const invested = investments.filter((i) => i.serviceId === s.id).reduce((a, i) => a + i.amount, 0);
			const list = wins.filter((w) => w.serviceId === s.id);
			const revenue = list.reduce((a, w) => a + w.amount, 0);
			const margin = s.marginPercent !== null ? s.marginPercent / 100 : null;
			const returned = margin !== null ? revenue * margin : revenue;
			const remaining = Math.max(0, invested - returned);
			const avgTicket = list.length ? revenue / list.length : 0;
			const perSale = margin !== null ? avgTicket * margin : avgTicket;
			const series = months.map((month) => ({
				month,
				invested: investments.filter((i) => i.serviceId === s.id && i.month <= month).reduce((a, i) => a + i.amount, 0),
				returned: wins
					.filter((w) => w.serviceId === s.id && w.month <= month)
					.reduce((a, w) => a + (margin !== null ? w.amount * margin : w.amount), 0),
			}));
			return {
				serviceId: s.id,
				service: s.name,
				invested,
				revenue,
				returned,
				usesMargin: margin !== null,
				remaining,
				paidBack: invested > 0 && remaining === 0,
				/** Vendas que faltam, no ticket médio atual, para o produto se pagar */
				salesToBreakEven: remaining > 0 && perSale > 0 ? Math.ceil(remaining / perSale) : remaining > 0 ? null : 0,
				series,
			};
		})
		.filter((p) => p.invested > 0)
		.sort((a, b) => b.invested - a.invested);
	return {
		cost,
		acquisitionCost,
		newClients: newClients.length,
		cac: round(cac, 2),
		avgMonthlyRevenue: round(avgMonthly, 2),
		/** Meses de receita do cliente para pagar o CAC */
		paybackMonths: cac !== null && avgMonthly > 0 ? round(cac / avgMonthly) : null,
		byKind: [...new Set(inv.map((i) => i.kind))].map((kind) => ({
			kind,
			amount: inv.filter((i) => i.kind === kind).reduce((a, i) => a + i.amount, 0),
		})),
		byChannel,
		byProduct,
		hasCosts: investments.length > 0,
	};
}
