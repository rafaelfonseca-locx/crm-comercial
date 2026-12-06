import { z } from "zod";
import { ARRIVALS, LOST_REASONS } from "./leads.options.js";

export const STAGES = ["NEW", "QUALIFICATION", "MEETING", "TRIAL", "CLOSING"] as const;
export const STATUSES = ["OPEN", "WON", "LOST", "NURTURING"] as const;
export const TEMPERATURES = ["COLD", "WARM", "HOT"] as const;
export const KINDS = ["PROSPECT", "PARTNER"] as const;
export const CHANNELS = ["DEMO", "WHATSAPP", "SITE", "MANUAL"] as const;
export const PARTICIPANT_ROLES = ["SDR", "CLOSER", "ONBOARDING", "TECHNICAL", "OBSERVER"] as const;

const optionalText = (max: number) =>
	z
		.string()
		.trim()
		.max(max, `Deve conter no máximo ${max} caracteres`)
		.nullish()
		.transform((v) => (v ? v : null));

/** "AAAA-MM" → primeiro dia do mês (UTC, como um campo DATE). */
export const monthInput = z
	.string()
	.regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido (use AAAA-MM)")
	.transform((v) => new Date(`${v}-01T00:00:00.000Z`));

export const leadBodySchema = z.object({
	name: z.string({ required_error: "Nome é obrigatório" }).trim().min(1, "Nome é obrigatório").max(120),
	email: z
		.string()
		.trim()
		.email("E-mail inválido")
		.nullish()
		.or(z.literal(""))
		.transform((v) => (v ? v.toLowerCase() : null)),
	phone: optionalText(30),
	jobTitle: optionalText(80),
	companyName: optionalText(120),
	companySize: optionalText(40),
	segment: optionalText(80),
	website: optionalText(200),
	city: optionalText(80),
	state: optionalText(2),
	temperature: z.enum(TEMPERATURES).nullish(),
	estimatedValue: z.coerce.number().min(0, "O valor deve ser positivo").nullish(),
	plan: optionalText(60),
	billingCycle: z.enum(["MONTHLY", "ANNUAL"]).nullish(),
	notes: optionalText(2000),
	channel: z.enum(CHANNELS).optional(),
	businessType: optionalText(120),
	managementRole: optionalText(120),
	contractsRange: optionalText(120),
	currentTool: optionalText(120),
	startTimeline: optionalText(120),
	howArrived: z.enum(ARRIVALS).nullish(),
	howArrivedDetail: optionalText(120),
	campaignId: z.coerce.number().int().positive().nullish(),
	requestedFeatures: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
	tags: z.array(z.string().trim().min(1).max(30)).max(20).optional(),
	source: z.string().trim().max(60).optional(),
	utmSource: optionalText(120),
	utmMedium: optionalText(120),
	utmCampaign: optionalText(120),
	ownerId: z.string().nullish(),
	stage: z.enum(STAGES).optional(),
	// Parceiro que indicou o lead
	referredById: z.coerce.number().int().positive().nullish(),
	// Indicação interna (pessoa da LocX)
	internalReferrerId: z.string().min(1).nullish(),
	// Mês previsto de fechamento ("AAAA-MM"), guardado como o primeiro dia do mês
	expectedCloseMonth: monthInput.nullish(),
});

export const leadUpdateSchema = leadBodySchema.partial();

export const leadListQuerySchema = z.object({
	search: z.string().trim().optional(),
	stage: z.enum(STAGES).optional(),
	status: z.enum([...STATUSES, "ALL"]).default("OPEN"),
	// Por padrão só clientes em potencial; parceiros ficam na página própria
	kind: z.enum([...KINDS, "ALL"]).default("PROSPECT"),
	referredById: z.coerce.number().int().positive().optional(),
	ownerId: z.string().optional(),
	mine: z.enum(["true", "false"]).optional(),
	source: z.string().optional(),
	channel: z.enum(CHANNELS).optional(),
	temperature: z.enum(TEMPERATURES).optional(),
	campaignId: z.coerce.number().int().positive().optional(),
	// Lista exata de leads (ex.: os leads por trás de um número do Início), separados por vírgula
	ids: z
		.string()
		.regex(/^\d+(,\d+)*$/, "Lista de ids inválida")
		.transform((v) => v.split(",").map(Number))
		.optional(),
	skip: z.coerce.number().int().min(0).default(0),
	take: z.coerce.number().int().min(1).max(1000).default(50),
	orderByColumn: z
		.enum(["createdAt", "name", "companyName", "estimatedValue", "stageChangedAt", "id", "wonAt", "lostAt"])
		.default("createdAt"),
	orderByAsc: z.enum(["true", "false"]).default("false"),
	// Aba "Arquivados": só os leads arquivados
	archived: z.enum(["true", "false"]).optional(),
});

export const moveStageSchema = z.object({ stage: z.enum(STAGES) });
// Mudança de etapa na mão: `force` (só gestores) passa por cima das travas
export const stageMoveSchema = moveStageSchema.extend({ force: z.boolean().optional() });

export const winSchema = z.object({
	// Data de fechamento (padrão: hoje). Não pode ser futura.
	wonAt: z.coerce
		.date({ invalid_type_error: "Data inválida" })
		.refine((d) => d.getTime() <= Date.now() + 60_000, "A data de fechamento não pode ser futura")
		.nullish(),
	estimatedValue: z.coerce.number().min(0).nullish(),
	plan: optionalText(60),
	billingCycle: z.enum(["MONTHLY", "ANNUAL"]).nullish(),
	note: optionalText(2000),
	// Venda indicada por parceiro: valores conferidos no diálogo (vazio: calcula pelo acordo)
	referralDiscount: z.coerce.number().min(0, "O desconto deve ser positivo").nullish(),
	commissionAmount: z.coerce.number().min(0, "A remuneração deve ser positiva").nullish(),
});

export const loseSchema = z.object({
	reason: z.enum(LOST_REASONS, {
		errorMap: (issue) => ({
			message: issue.code === "invalid_type" ? "Motivo é obrigatório" : "Selecione um motivo da lista",
		}),
	}),
	detail: z
		.string({ required_error: "Detalhe o motivo da perda" })
		.trim()
		.min(1, "Detalhe o motivo da perda")
		.max(500, "Deve conter no máximo 500 caracteres"),
	note: optionalText(2000),
});

export const nurtureSchema = z.object({
	resumeAt: z.coerce.date({ required_error: "Informe quando retomar", invalid_type_error: "Data inválida" }),
	note: optionalText(2000),
});

export const campaignSchema = z.object({
	name: z.string({ required_error: "Nome é obrigatório" }).trim().min(1, "Nome é obrigatório").max(60),
	active: z.boolean().optional(),
});

export const participantSchema = z.object({
	userId: z.string({ required_error: "Pessoa é obrigatória" }).min(1, "Pessoa é obrigatória"),
	role: z.enum(PARTICIPANT_ROLES).default("OBSERVER"),
});

export const kindSchema = z.object({ kind: z.enum(KINDS) });

export const transferSchema = z.object({ ownerId: z.string().min(1, "Responsável é obrigatório") });

export const wonDateSchema = z.object({
	wonAt: z.coerce
		.date({ required_error: "Informe a data de fechamento", invalid_type_error: "Data inválida" })
		.refine((d) => d.getTime() <= Date.now() + 60_000, "A data de fechamento não pode ser futura"),
});

/** O lead respondeu: registra e define o próximo passo (uma tarefa), a menos que já exista tarefa ou reunião. */
export const cadenceReplySchema = z.object({
	note: optionalText(2000),
	nextTask: z
		.object({
			title: z.string().trim().min(1, "Título é obrigatório").max(160),
			dueAt: z.coerce.date({ required_error: "Data é obrigatória", invalid_type_error: "Data inválida" }),
		})
		.nullish(),
});

const bulkIds = z.array(z.coerce.number().int().positive()).min(1, "Selecione ao menos um lead").max(500);

export const bulkActionSchema = z.discriminatedUnion("action", [
	z.object({ action: z.literal("transfer"), ids: bulkIds, ownerId: z.string().min(1, "Responsável é obrigatório") }),
	z.object({ action: z.literal("addTag"), ids: bulkIds, tag: z.string().trim().min(1, "Tag é obrigatória").max(30) }),
	z.object({ action: z.literal("startCadence"), ids: bulkIds }),
	// null tira a campanha dos leads
	z.object({ action: z.literal("setCampaign"), ids: bulkIds, campaignId: z.number().int().positive().nullable() }),
	z.object({
		action: z.literal("nurture"),
		ids: bulkIds,
		resumeAt: nurtureSchema.shape.resumeAt,
		note: optionalText(2000),
	}),
]);

export const AGREEMENT_TYPES = ["REFERRAL_ONLY", "DISCOUNT", "COMMISSION", "DISCOUNT_AND_COMMISSION"] as const;
export const COMMISSION_TYPES = ["PERCENT", "FIXED", "SUBSCRIPTION_DISCOUNT"] as const;
export const COMMISSION_STATUSES = ["NOT_APPLICABLE", "PENDING", "PAID"] as const;

const positiveMonths = z.coerce.number().int().min(1, "Mínimo de 1 mês").max(120).nullish();

/** Acordo do parceiro: desconto e remuneração são opcionais, conforme o tipo. */
export const agreementSchema = z
	.object({
		agreementType: z.enum(AGREEMENT_TYPES),
		discountType: z.enum(["PERCENT", "FIXED"]).nullish(),
		discountValue: z.coerce.number().min(0, "O desconto deve ser positivo").nullish(),
		discountMonths: positiveMonths,
		commissionType: z.enum(COMMISSION_TYPES).nullish(),
		commissionValue: z.coerce.number().min(0, "A remuneração deve ser positiva").nullish(),
		commissionMonths: positiveMonths,
		agreementNotes: optionalText(2000),
		referralDefaultOwnerId: z.string().min(1).nullish(),
	})
	.superRefine((value, ctx) => {
		const withDiscount = value.agreementType === "DISCOUNT" || value.agreementType === "DISCOUNT_AND_COMMISSION";
		const withCommission = value.agreementType === "COMMISSION" || value.agreementType === "DISCOUNT_AND_COMMISSION";
		if (withDiscount && (!value.discountType || value.discountValue === null || value.discountValue === undefined)) {
			ctx.addIssue({ code: "custom", path: ["discountValue"], message: "Informe o desconto para o indicado" });
		}
		if (withDiscount && value.discountType === "PERCENT" && (value.discountValue ?? 0) > 100) {
			ctx.addIssue({ code: "custom", path: ["discountValue"], message: "O desconto não pode passar de 100%" });
		}
		if (
			withCommission &&
			(!value.commissionType || value.commissionValue === null || value.commissionValue === undefined)
		) {
			ctx.addIssue({ code: "custom", path: ["commissionValue"], message: "Informe a remuneração do parceiro" });
		}
		if (withCommission && value.commissionType === "PERCENT" && (value.commissionValue ?? 0) > 100) {
			ctx.addIssue({ code: "custom", path: ["commissionValue"], message: "O percentual não pode passar de 100%" });
		}
	});

export const commissionSchema = z.object({
	commissionStatus: z.enum(COMMISSION_STATUSES),
	commissionPaidAt: z.coerce.date().nullish(),
	commissionAmount: z.coerce.number().min(0, "A remuneração deve ser positiva").nullish(),
	referralDiscount: z.coerce.number().min(0, "O desconto deve ser positivo").nullish(),
});

export const partnersQuerySchema = z.object({
	// Início do período para o total pago (vazio: desde sempre)
	paidFrom: z.coerce.date().optional(),
});

export const internalReferrerSchema = z.object({
	name: z.string({ required_error: "Nome é obrigatório" }).trim().min(1, "Nome é obrigatório").max(80),
	defaultOwnerId: z.string().min(1).nullish(),
	active: z.boolean().optional(),
});
