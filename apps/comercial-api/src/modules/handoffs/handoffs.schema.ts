import { z } from "zod";

const text = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.nullish()
		.transform((v) => v || null);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida");
const money = z.coerce.number().min(0).max(1e12);
const percent = z.coerce.number().min(-100).max(100);

/** O que o comercial promete ao ganhar (obrigatório no ganho pela tela do negócio). */
export const handoffPromiseSchema = z.object({
	scope: z.string().trim().min(3, "Descreva o escopo vendido").max(4000),
	promisedAt: day,
	successFeeEstimate: money.default(0),
	specialConditions: text(4000),
	deliveryOwner: z.string().trim().min(2, "Informe o responsável pela entrega").max(120),
	marginPlanned: percent.nullish(),
});

/** O que a operação registra depois: escopo entregue, datas, fee e margem realizados e satisfação. */
export const handoffDeliverySchema = z.object({
	scopeStatus: z.enum(["PENDING", "FULL", "PARTIAL", "NOT_DELIVERED"]).optional(),
	deliveryNote: text(4000),
	startedAt: day.nullish(),
	deliveredAt: day.nullish(),
	successFeeActual: money.nullish(),
	marginActual: percent.nullish(),
	satisfaction: z.coerce.number().int().min(0).max(10).nullish(),
	satisfactionNote: text(2000),
});

export type HandoffPromise = z.infer<typeof handoffPromiseSchema>;
export type HandoffDelivery = z.infer<typeof handoffDeliverySchema>;

/** "AAAA-MM-DD" → data UTC (campos só data). */
export const toDay = (value: string | null | undefined) => (value ? new Date(`${value}T00:00:00Z`) : value);
