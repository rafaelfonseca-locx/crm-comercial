/**
 * Gestão por serviço: cada serviço do catálogo com receita ganha, ticket, conversão, ciclo de venda,
 * pipeline e perdas, no período e no mesmo período do ano anterior.
 * Rentabilidade de verdade pede o custo de entrega de cada serviço, que o CRM ainda não guarda.
 */
export type ServiceDeal = {
	serviceId: number;
	service: string;
	line: string;
	status: string;
	amount: number;
	weighted: number;
	createdAt: Date;
	wonAt: Date | null;
	closedAt: Date | null;
	declineReason: string | null;
};

const DAY = 24 * 60 * 60 * 1000;
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const within = (date: Date | null, start: Date, end: Date) => !!date && date >= start && date < end;

export function serviceInsights(
	deals: ServiceDeal[],
	range: { start: Date; end: Date },
	previous: { start: Date; end: Date },
	monthOf: (date: Date) => string,
	months: string[],
) {
	const ids = [...new Set(deals.map((d) => d.serviceId))];
	return ids
		.map((id) => {
			const list = deals.filter((d) => d.serviceId === id);
			const won = list.filter((d) => d.status === "WON" && within(d.wonAt, range.start, range.end));
			const lost = list.filter((d) => d.status === "DECLINED" && within(d.closedAt, range.start, range.end));
			const prevWon = list.filter((d) => d.status === "WON" && within(d.wonAt, previous.start, previous.end));
			const open = list.filter((d) => d.status === "OPEN" || d.status === "STAND_BY");
			const amount = sum(won.map((d) => d.amount));
			const cycles = won.map((d) => ((d.wonAt as Date).getTime() - d.createdAt.getTime()) / DAY);
			const reasons = new Map<string, number>();
			for (const d of lost) reasons.set(d.declineReason ?? "", (reasons.get(d.declineReason ?? "") ?? 0) + 1);
			const topReason = [...reasons.entries()].sort((a, b) => b[1] - a[1])[0];
			return {
				serviceId: id,
				service: list[0].service,
				line: list[0].line,
				won: won.length,
				amount,
				avgTicket: won.length ? amount / won.length : 0,
				winRate: won.length + lost.length ? won.length / (won.length + lost.length) : null,
				avgCycleDays: cycles.length ? Math.round(sum(cycles) / cycles.length) : null,
				lost: lost.length,
				lostAmount: sum(lost.map((d) => d.amount)),
				topLossReason: topReason ? topReason[0] || null : null,
				created: list.filter((d) => within(d.createdAt, range.start, range.end)).length,
				openCount: open.length,
				openAmount: sum(open.map((d) => d.amount)),
				weighted: sum(open.map((d) => d.weighted)),
				prevWon: prevWon.length,
				prevAmount: sum(prevWon.map((d) => d.amount)),
				monthly: months.map((month) => {
					const m = won.filter((d) => monthOf(d.wonAt as Date) === month);
					return { month, won: m.length, amount: sum(m.map((d) => d.amount)) };
				}),
			};
		})
		.filter((s) => s.won || s.lost || s.openCount || s.prevWon || s.created)
		.sort((a, b) => b.amount - a.amount || b.openAmount - a.openAmount);
}
