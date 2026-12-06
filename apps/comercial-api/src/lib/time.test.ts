import { describe, expect, it } from "vitest";
import {
	closingMoment,
	endOfLocalDay,
	localMonthKey,
	localMonthRange,
	localWeekKey,
	startOfLocalDay,
	zonedParts,
} from "./time.js";

describe("datas no fuso de São Paulo", () => {
	it("22h de Brasília ainda é o mesmo dia e o mesmo mês", () => {
		const late = new Date("2026-12-01T01:30:00Z"); // 30/11 22:30 em Brasília
		expect(zonedParts(late).day).toBe(30);
		expect(localMonthKey(late)).toBe("2026-11");
		expect(startOfLocalDay(late).toISOString()).toBe("2026-11-30T03:00:00.000Z");
		expect(endOfLocalDay(late).toISOString()).toBe("2026-12-01T02:59:59.999Z");
	});

	it("intervalo do mês começa à meia-noite local", () => {
		const { start, end } = localMonthRange(2026, 12);
		expect(start.toISOString()).toBe("2026-12-01T03:00:00.000Z");
		expect(end.toISOString()).toBe("2027-01-01T03:00:00.000Z");
	});

	it("semana começa na segunda-feira local", () => {
		expect(localWeekKey(new Date("2026-12-07T02:00:00Z"))).toBe("2026-11-30"); // domingo 06/12 23h
		expect(localWeekKey(new Date("2026-12-07T04:00:00Z"))).toBe("2026-12-07"); // segunda 01h
	});
});

describe("closingMoment", () => {
	const now = new Date("2026-12-05T21:30:00Z"); // 18h30 em São Paulo

	it("hoje usa o momento atual", () => {
		expect(closingMoment("2026-12-05", now)?.toISOString()).toBe(now.toISOString());
	});

	it("dia anterior vira meio-dia local", () => {
		expect(closingMoment("2026-11-30", now)?.toISOString()).toBe("2026-11-30T15:00:00.000Z");
	});

	it("não aceita data futura nem formato inválido", () => {
		expect(closingMoment("2026-12-06", now)).toBeNull();
		expect(closingMoment("05/12/2026", now)).toBeNull();
	});
});
