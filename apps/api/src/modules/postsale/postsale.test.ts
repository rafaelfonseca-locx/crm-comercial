import { describe, expect, it } from "vitest";
import { POSTSALE_KIND, buildPostSaleTasks, healthSchema } from "./postsale.js";

const DAY = 24 * 60 * 60 * 1000;

describe("buildPostSaleTasks", () => {
	const wonAt = new Date("2026-11-10T12:00:00Z");
	const tasks = buildPostSaleTasks(42, wonAt, "owner-1", "user-1");

	it("cria boas-vindas, check-in de uso, check-in e revisão em D+2, D+7, D+30 e D+90", () => {
		expect(tasks.map((t) => (t.dueAt.getTime() - wonAt.getTime()) / DAY)).toEqual([2, 7, 30, 90]);
		expect(tasks.map((t) => t.title)).toEqual([
			"Pós-venda: Boas-vindas (D+2)",
			"Pós-venda: Check-in de uso (D+7)",
			"Pós-venda: Check-in (D+30)",
			"Pós-venda: Revisão (D+90)",
		]);
	});

	it("atribui as tarefas ao responsável e marca como pós-venda", () => {
		for (const task of tasks) {
			expect(task).toMatchObject({ leadId: 42, type: "TASK", assigneeId: "owner-1", authorId: "user-1" });
			expect(task.metadata.kind).toBe(POSTSALE_KIND);
		}
	});
});

describe("healthSchema", () => {
	it("aceita mudança de saúde sem motivo", () => {
		expect(healthSchema.safeParse({ health: "AT_RISK", note: "Reclamou do suporte" }).success).toBe(true);
	});

	it("exige motivo e detalhe ao marcar Cancelou", () => {
		const result = healthSchema.safeParse({ health: "CHURNED" });
		expect(result.success).toBe(false);
		expect(result.error?.issues.map((i) => i.path[0])).toEqual(["churnReason", "churnDetail"]);
	});

	it("rejeita motivo fora da lista padronizada", () => {
		expect(healthSchema.safeParse({ health: "CHURNED", churnReason: "Qualquer", churnDetail: "x" }).success).toBe(
			false,
		);
	});

	it("aceita cancelamento com motivo da lista e detalhe", () => {
		const ok = healthSchema.safeParse({ health: "CHURNED", churnReason: "Preço", churnDetail: "Achou caro" });
		expect(ok.success).toBe(true);
	});
});
