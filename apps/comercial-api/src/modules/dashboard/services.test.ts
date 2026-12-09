import { describe, expect, it } from "vitest";
import { serviceInsights } from "./services.js";

const d = (day: number, month = 0, year = 2026) => new Date(Date.UTC(year, month, day));
const base = { service: "Recovery", line: "Recuperação", weighted: 0, declineReason: null, closedAt: null };

describe("gestão por serviço", () => {
	it("receita, ticket, conversão, ciclo, perdas e ano anterior por serviço", () => {
		const rows = serviceInsights(
			[
				{ ...base, serviceId: 1, status: "WON", amount: 100, createdAt: d(1), wonAt: d(11), closedAt: d(11) },
				{ ...base, serviceId: 1, status: "WON", amount: 300, createdAt: d(1), wonAt: d(31), closedAt: d(31) },
				{
					...base,
					serviceId: 1,
					status: "DECLINED",
					amount: 50,
					createdAt: d(2),
					wonAt: null,
					closedAt: d(5),
					declineReason: "PRICE",
				},
				{ ...base, serviceId: 1, status: "OPEN", amount: 70, weighted: 7, createdAt: d(3), wonAt: null },
				{ ...base, serviceId: 1, status: "WON", amount: 90, createdAt: d(1, 0, 2025), wonAt: d(5, 0, 2025) },
			],
			{ start: d(1), end: d(1, 0, 2027) },
			{ start: d(1, 0, 2025), end: d(1, 0, 2026) },
			(date) => date.toISOString().slice(0, 7),
			["2026-01"],
		);
		expect(rows[0]).toMatchObject({
			won: 2,
			amount: 400,
			avgTicket: 200,
			avgCycleDays: 20,
			lost: 1,
			lostAmount: 50,
			topLossReason: "PRICE",
			openAmount: 70,
			weighted: 7,
			prevWon: 1,
			prevAmount: 90,
		});
		expect(rows[0].winRate).toBeCloseTo(2 / 3);
		expect(rows[0].monthly[0]).toEqual({ month: "2026-01", won: 2, amount: 400 });
	});
});
