/**
 * Visão de clientes: onde estão os clientes, que serviço contratam e qual mercado (segmento) é mais atrativo.
 * Recebe todos os negócios (ganhos, declinados e em andamento) com o segmento da empresa.
 */
export type ClientDeal = {
	companyId: number;
	segment: string | null;
	service: string;
	status: string;
	amount: number;
	isClient: boolean;
};

const NO_SEGMENT = "Sem segmento";
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export function clientInsights(deals: ClientDeal[]) {
	const seg = (d: ClientDeal) => d.segment?.trim() || NO_SEGMENT;
	const won = deals.filter((d) => d.status === "WON");
	const services = [...new Set(won.map((d) => d.service))];
	const segments = [...new Set(deals.map(seg))];

	const byService = services
		.map((service) => {
			const list = won.filter((d) => d.service === service);
			return {
				service,
				clients: new Set(list.map((d) => d.companyId)).size,
				deals: list.length,
				amount: sum(list.map((d) => d.amount)),
			};
		})
		.sort((a, b) => b.amount - a.amount || b.deals - a.deals);

	const bySegment = segments
		.map((segment) => {
			const all = deals.filter((d) => seg(d) === segment);
			const w = all.filter((d) => d.status === "WON");
			const declined = all.filter((d) => d.status === "DECLINED").length;
			const open = all.filter((d) => d.status === "OPEN" || d.status === "STAND_BY");
			const amount = sum(w.map((d) => d.amount));
			const top = (by: "deals" | "amount") =>
				services
					.map((service) => {
						const list = w.filter((d) => d.service === service);
						return { service, deals: list.length, amount: sum(list.map((d) => d.amount)) };
					})
					.filter((s) => s.deals > 0)
					.sort((a, b) => b[by] - a[by])[0]?.service ?? null;
			return {
				segment,
				clients: new Set(w.map((d) => d.companyId)).size,
				wonDeals: w.length,
				amount,
				avgTicket: w.length ? amount / w.length : 0,
				winRate: w.length + declined ? w.length / (w.length + declined) : null,
				openDeals: open.length,
				openAmount: sum(open.map((d) => d.amount)),
				topServiceByDeals: top("deals"),
				topServiceByAmount: top("amount"),
				services: Object.fromEntries(
					services.map((service) => {
						const list = w.filter((d) => d.service === service);
						return [service, { deals: list.length, amount: sum(list.map((d) => d.amount)) }];
					}),
				),
			};
		})
		.filter((s) => s.wonDeals > 0 || s.openDeals > 0)
		.sort((a, b) => b.amount - a.amount || b.openAmount - a.openAmount);

	const clientDeals = deals.filter((d) => d.isClient);
	const expansion = clientDeals.filter((d) => d.status === "OPEN" || d.status === "STAND_BY");
	return {
		totals: {
			clients: new Set(won.map((d) => d.companyId)).size,
			wonDeals: won.length,
			amount: sum(won.map((d) => d.amount)),
			avgTicket: won.length ? sum(won.map((d) => d.amount)) / won.length : 0,
			expansionDeals: expansion.length,
			expansionAmount: sum(expansion.map((d) => d.amount)),
		},
		byService,
		bySegment,
	};
}
