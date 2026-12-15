import { describe, expect, it } from "vitest";
import { portfolioDecisions } from "./portfolio-decision.js";

describe("decisão de portfólio", () => {
	it("classifica escalar, apostar, repensar e manter", () => {
		const r = portfolioDecisions([
			{ serviceId: 1, amount: 200, prevAmount: 100, winRate: 0.5, won: 10, openAmount: 10, marginPercent: 30 },
			{ serviceId: 2, amount: 0, prevAmount: 0, winRate: null, won: 0, openAmount: 500, marginPercent: null },
			{ serviceId: 3, amount: 50, prevAmount: 100, winRate: 0.1, won: 5, openAmount: 0, marginPercent: 20 },
			{ serviceId: 4, amount: 100, prevAmount: 100, winRate: 0.3, won: 5, openAmount: 0, marginPercent: -5 },
		]);
		expect(r.get(1)?.decision).toBe("SCALE");
		expect(r.get(2)?.decision).toBe("BET");
		expect(r.get(3)?.decision).toBe("RETHINK");
		expect(r.get(4)?.decision).toBe("RETHINK");
	});
});
