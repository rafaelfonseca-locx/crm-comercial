import { describe, expect, it } from "vitest";
import { PAUSE_DAYS, isPaused, pausePlan } from "./cadence.pause.js";

const now = new Date("2026-12-08T12:00:00Z");
const inDays = (days: number) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

describe("pausa da cadência", () => {
	it("empurra o toque em aberto para o fim da pausa", () => {
		const plan = pausePlan(now, inDays(1));
		expect(plan.until).toEqual(inDays(PAUSE_DAYS));
		expect(plan.dueAt).toEqual(inDays(PAUSE_DAYS));
	});

	it("não puxa para antes um toque que já estava mais longe", () => {
		expect(pausePlan(now, inDays(10)).dueAt).toEqual(inDays(10));
	});

	it("nova conversa durante a pausa estende a pausa, nunca encurta", () => {
		expect(pausePlan(now, null, inDays(5)).until).toEqual(inDays(5));
		expect(pausePlan(now, null, inDays(1)).until).toEqual(inDays(PAUSE_DAYS));
	});

	it("só conta como pausada enquanto a data não passou", () => {
		expect(isPaused(inDays(1), now)).toBe(true);
		expect(isPaused(inDays(-1), now)).toBe(false);
		expect(isPaused(null, now)).toBe(false);
	});
});
