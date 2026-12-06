import { z } from "zod";

const text = (max: number) => z.string().trim().min(1, "Campo obrigatório").max(max);
const optionalText = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.nullish()
		.transform((v) => v || null);

export const STEP_CHANNELS = ["WHATSAPP", "CALL", "EMAIL"] as const;
export const SCRIPT_STAGES = ["QUALIFICATION", "MEETING", "CLOSING"] as const;
export const OBJECTION_STAGES = ["QUALIFICATION", "MEETING", "TRIAL", "CLOSING"] as const;

export const cadenceStepSchema = z.object({
	day: z.coerce.number().int().min(-30, "Dia inválido").max(90, "Dia inválido"),
	channel: z.enum(STEP_CHANNELS),
	title: text(160),
	message: text(4000),
});
export const cadenceStepsSchema = z.array(cadenceStepSchema).min(1, "Inclua pelo menos um toque").max(20);

export const cadenceUpdateSchema = z.object({
	name: text(120).optional(),
	description: optionalText(1000),
	active: z.boolean().optional(),
	steps: cadenceStepsSchema.optional(),
});

export const scriptItemSchema = z.object({ id: text(60), text: text(300), hint: optionalText(1000) });
export const scriptItemsSchema = z.array(scriptItemSchema).max(40);
export const scriptUpdateSchema = z.object({ title: text(120).optional(), items: scriptItemsSchema.optional() });

export const objectionSchema = z.object({
	stage: z.enum(OBJECTION_STAGES).nullable(),
	title: text(160),
	customerSays: optionalText(500),
	response: text(4000),
	feature: optionalText(80),
	active: z.boolean().optional(),
});

export const leadChecklistSchema = z.object({ itemId: text(60), done: z.boolean() });
export const leadObjectionSchema = z.object({ objectionId: z.number().int().positive() });
export const cadenceStartSchema = z.object({
	key: z.string().trim().min(1).max(60).nullish(),
	// Troca manual: encerra a cadência atual e começa a escolhida
	replace: z.boolean().optional(),
});

/** "Feito": a mensagem como foi enviada (o vendedor pode ter ajustado o texto sugerido). */
export const touchDoneSchema = z.object({ message: optionalText(4000) });
export const touchPostponeSchema = z.object({
	dueAt: z.coerce.date({ required_error: "Informe a nova data", invalid_type_error: "Data inválida" }),
});
