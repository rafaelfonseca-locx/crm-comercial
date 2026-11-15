import type { CustomerHealth, Prisma } from "@prisma/client";
import { z } from "zod";

const DAY = 24 * 60 * 60 * 1000;

/** Marca das tarefas criadas automaticamente pelo pós-venda (campo metadata da atividade). */
export const POSTSALE_KIND = "POSTSALE";

/** Roteiro de pós-venda criado ao marcar a venda como ganha. */
export const POSTSALE_TASKS = [
	{ key: "welcome", dayOffset: 2, title: "Boas-vindas" },
	{ key: "usage", dayOffset: 7, title: "Check-in de uso" },
	{ key: "checkin", dayOffset: 30, title: "Check-in" },
	{ key: "review", dayOffset: 90, title: "Revisão" },
] as const;

export const HEALTH_LABELS: Record<CustomerHealth, string> = {
	HEALTHY: "Saudável",
	ATTENTION: "Atenção",
	AT_RISK: "Em risco",
	CHURNED: "Cancelou",
};

export const CHURN_REASONS = [
	"Preço",
	"Falta de funcionalidade",
	"Não usou o sistema",
	"Dificuldade de implantação",
	"Suporte/atendimento",
	"Escolheu concorrente",
	"Encerrou ou pausou o negócio",
	"Outro",
] as const;

/** Tarefas D+2, D+7, D+30 e D+90 a partir da data da venda. */
export function buildPostSaleTasks(leadId: number, wonAt: Date, assigneeId: string | null, authorId: string | null) {
	return POSTSALE_TASKS.map(
		(task) =>
			({
				leadId,
				type: "TASK",
				title: `Pós-venda: ${task.title} (D+${task.dayOffset})`,
				dueAt: new Date(wonAt.getTime() + task.dayOffset * DAY),
				assigneeId,
				authorId,
				metadata: { kind: POSTSALE_KIND, step: task.key, dayOffset: task.dayOffset },
			}) satisfies Prisma.ActivityCreateManyInput,
	);
}

/** Filtro das tarefas de pós-venda ainda não concluídas. */
export const pendingPostSaleTasks = (leadId?: number) =>
	({
		...(leadId ? { leadId } : {}),
		type: "TASK",
		completedAt: null,
		metadata: { path: ["kind"], equals: POSTSALE_KIND },
	}) satisfies Prisma.ActivityWhereInput;

export const healthSchema = z
	.object({
		health: z.enum(["HEALTHY", "ATTENTION", "AT_RISK", "CHURNED"], {
			required_error: "Saúde é obrigatória",
			invalid_type_error: "Saúde inválida",
		}),
		churnReason: z.enum(CHURN_REASONS, { invalid_type_error: "Motivo inválido" }).nullish(),
		churnDetail: z.string().trim().max(2000).nullish(),
		note: z.string().trim().max(2000).nullish(),
	})
	.superRefine((data, ctx) => {
		if (data.health !== "CHURNED") return;
		if (!data.churnReason) {
			ctx.addIssue({ code: "custom", path: ["churnReason"], message: "Motivo do cancelamento é obrigatório" });
		}
		if (!data.churnDetail) {
			ctx.addIssue({ code: "custom", path: ["churnDetail"], message: "Detalhe do cancelamento é obrigatório" });
		}
	});
