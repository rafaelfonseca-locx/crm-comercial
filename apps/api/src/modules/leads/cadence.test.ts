import { describe, expect, it } from "vitest";
import { buildCadenceTasks, cadenceProgress } from "./cadence.js";

const DAY = 24 * 60 * 60 * 1000;
const start = new Date("2026-11-16T09:00:00Z");
const plusDays = (days: number) => new Date(start.getTime() + days * DAY);

describe("buildCadenceTasks", () => {
	it("cria as tarefas D0, D2, D5 e D10 a partir do início", () => {
		const tasks = buildCadenceTasks(start);
		expect(tasks.map((t) => t.cadenceDay)).toEqual([0, 2, 5, 10]);
		expect(tasks.map((t) => t.dueAt)).toEqual([plusDays(0), plusDays(2), plusDays(5), plusDays(10)]);
	});
});

describe("cadenceProgress", () => {
	it("sem cadência não há progresso", () => {
		expect(cadenceProgress(null)).toBeNull();
	});

	it("indica o dia em que a cadência está", () => {
		expect(cadenceProgress(start, plusDays(0))?.step).toBe(0);
		expect(cadenceProgress(start, plusDays(1.5))?.step).toBe(0);
		expect(cadenceProgress(start, plusDays(2))?.step).toBe(2);
		expect(cadenceProgress(start, plusDays(6))?.step).toBe(5);
		expect(cadenceProgress(start, plusDays(10))).toMatchObject({ step: 10, lastStep: 10, finished: false });
	});

	it("termina sem resposta depois do dia inteiro do D10", () => {
		expect(cadenceProgress(start, plusDays(10.9))?.finished).toBe(false);
		expect(cadenceProgress(start, plusDays(11))?.finished).toBe(true);
	});
});
