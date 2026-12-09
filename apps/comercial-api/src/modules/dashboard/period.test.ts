import { describe, expect, it } from "vitest";
import { requestedMonth, resolvePeriod } from "./period.js";

const tz = "America/Sao_Paulo";
const now = new Date("2026-12-09T15:00:00Z");

describe("período do painel", () => {
	it("últimos N dias", () => {
		const p = resolvePeriod("30", now, tz);
		expect(p).toMatchObject({ key: "30", days: 30, end: now });
	});

	it("este mês termina agora; mês fechado vai até o fim", () => {
		const month = resolvePeriod("month", now, tz);
		expect(month.key).toBe("month:2026-12");
		expect(month.start.toISOString()).toBe("2026-12-01T03:00:00.000Z");
		expect(month.end).toEqual(now);
		const last = resolvePeriod("last-month", now, tz);
		expect(last.key).toBe("month:2026-11");
		expect(last.end.toISOString()).toBe("2026-12-01T03:00:00.000Z");
		expect(resolvePeriod("month:2026-01", now, tz).days).toBe(31);
	});

	it("trimestre e ano", () => {
		expect(resolvePeriod("quarter", now, tz).start.toISOString()).toBe("2026-10-01T03:00:00.000Z");
		expect(resolvePeriod("year:2025", now, tz).days).toBe(365);
	});

	it("mês pedido ou o atual", () => {
		expect(requestedMonth("2026-03", now, tz)).toBe("2026-03");
		expect(requestedMonth("x", now, tz)).toBe("2026-12");
	});
});
