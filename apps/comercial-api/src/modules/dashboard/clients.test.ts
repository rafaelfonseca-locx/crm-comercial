import { describe, expect, it } from "vitest";
import { clientInsights } from "./clients.js";

const deal = (companyId: number, segment: string | null, service: string, status: string, amount: number) => ({
	companyId,
	segment,
	service,
	status,
	amount,
	isClient: status === "WON" || companyId === 1,
});

describe("visão de clientes", () => {
	it("agrupa por serviço e segmento e aponta o serviço que domina", () => {
		const r = clientInsights([
			deal(1, "Varejo", "Recovery", "WON", 100),
			deal(1, "Varejo", "BI", "OPEN", 50),
			deal(2, "Varejo", "Recovery", "WON", 300),
			deal(3, "Varejo", "BI", "WON", 500),
			deal(4, "Varejo", "BI", "DECLINED", 10),
			deal(5, null, "Laudos", "WON", 20),
		]);
		expect(r.totals).toMatchObject({ clients: 4, wonDeals: 4, amount: 920, expansionDeals: 1, expansionAmount: 50 });
		expect(r.byService[0]).toMatchObject({ service: "BI", deals: 1, amount: 500 });
		const varejo = r.bySegment.find((s) => s.segment === "Varejo");
		expect(varejo).toMatchObject({
			clients: 3,
			wonDeals: 3,
			amount: 900,
			topServiceByDeals: "Recovery",
			topServiceByAmount: "BI",
			winRate: 0.75,
			openAmount: 50,
		});
		expect(r.bySegment.find((s) => s.segment === "Sem segmento")?.clients).toBe(1);
	});
});
