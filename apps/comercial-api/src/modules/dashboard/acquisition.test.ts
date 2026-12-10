import { describe, expect, it } from "vitest";
import { acquisitionInsights } from "./acquisition.js";

describe("CAC, payback e retorno de produto", () => {
	it("calcula CAC por canal, payback e quanto falta para o produto se pagar", () => {
		const r = acquisitionInsights(
			[
				{ month: "2026-01", kind: "MARKETING", channel: "Google", serviceId: null, amount: 1000 },
				{ month: "2026-01", kind: "PRODUCT", channel: "", serviceId: 7, amount: 10000 },
			],
			[
				{ month: "2026-01", channel: "Google", serviceId: 7, amount: 2400, monthlyRevenue: 200, isNewClient: true },
				{ month: "2026-02", channel: "Google", serviceId: 7, amount: 2400, monthlyRevenue: 200, isNewClient: true },
				{ month: "2026-02", channel: "Indicação", serviceId: 1, amount: 500, monthlyRevenue: 50, isNewClient: false },
			],
			[{ id: 7, name: "Patrimonial", marginPercent: 50 }],
			["2026-01", "2026-02"],
		);
		expect(r.cac).toBe(500);
		expect(r.paybackMonths).toBe(2.5);
		expect(r.byChannel.find((c) => c.channel === "Google")).toMatchObject({ cac: 500, roi: 4.8 });
		const product = r.byProduct[0];
		expect(product).toMatchObject({ invested: 10000, returned: 2400, remaining: 7600, salesToBreakEven: 7 });
		expect(product.series[1].returned).toBe(2400);
	});
});
