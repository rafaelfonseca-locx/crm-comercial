import { describe, expect, it } from "vitest";
import { cadenceProgress, nextTouchDueAt } from "./cadence.js";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const start = new Date("2026-11-16T12:00:00Z");
const plus = (ms: number) => new Date(start.getTime() + ms);

describe("cadenceProgress", () => {
	it("sem cadência não há progresso", () => {
		expect(cadenceProgress({ startedAt: null, done: 0, total: 4 })).toBeNull();
	});

	it("conta toques feitos, não dias corridos", () => {
		// Cinco dias depois, mas só um toque feito: continua no segundo toque
		expect(cadenceProgress({ startedAt: start, done: 1, total: 4, now: plus(5 * DAY) })).toMatchObject({
			done: 1,
			total: 4,
			finished: false,
		});
	});

	it("termina sem resposta um dia depois do último toque", () => {
		const lastDoneAt = plus(10 * DAY);
		expect(cadenceProgress({ startedAt: start, done: 4, total: 4, lastDoneAt, now: plus(10.5 * DAY) })?.finished).toBe(
			false,
		);
		expect(cadenceProgress({ startedAt: start, done: 4, total: 4, lastDoneAt, now: plus(11 * DAY) })?.finished).toBe(
			true,
		);
	});

	it("não passa do total", () => {
		expect(cadenceProgress({ startedAt: start, done: 9, total: 4 })?.done).toBe(4);
	});
});

describe("nextTouchDueAt", () => {
	it("conta o intervalo a partir do toque feito, não do início", () => {
		// D2 feito no dia 4: o D5 fica três dias depois
		const doneAt = plus(4 * DAY);
		expect(nextTouchDueAt(doneAt, 2, 5)).toEqual(plus(7 * DAY));
	});

	it("toque no mesmo dia vence uma hora depois", () => {
		expect(nextTouchDueAt(start, 0, 0)).toEqual(plus(HOUR));
	});
});
