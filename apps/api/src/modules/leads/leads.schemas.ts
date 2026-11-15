import { z } from "zod";

export const STAGES = ["NEW", "QUALIFICATION", "MEETING", "TRIAL", "CLOSING"] as const;
export const STATUSES = ["OPEN", "WON", "LOST"] as const;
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
	skip: z.coerce.number().int().min(0).default(0),
	take: z.coerce.number().int().min(1).max(1000).default(50),
	orderByColumn: z
		.enum(["createdAt", "name", "companyName", "estimatedValue", "stageChangedAt", "id", "wonAt", "lostAt"])
		.default("createdAt"),
	orderByAsc: z.enum(["true", "false"]).default("false"),
});

export const moveStageSchema = z.object({ stage: z.enum(STAGES) });

export const winSchema = z.object({
	estimatedValue: z.coerce.number().min(0).nullish(),
	plan: optionalText(60),
	billingCycle: z.enum(["MONTHLY", "ANNUAL"]).nullish(),
	note: optionalText(2000),
	// Venda indicada por parceiro: valores conferidos no diálogo (vazio: calcula pelo acordo)
	referralDiscount: z.coerce.number().min(0, "O desconto deve ser positivo").nullish(),
	commissionAmount: z.coerce.number().min(0, "A remuneração deve ser positiva").nullish(),
});

export const loseSchema = z.object({
	reason: z.string({ required_error: "Motivo é obrigatório" }).trim().min(1, "Motivo é obrigatório").max(120),
	note: optionalText(2000),
});

export const participantSchema = z.object({
	userId: z.string({ required_error: "Pessoa é obrigatória" }).min(1, "Pessoa é obrigatória"),
	role: z.enum(PARTICIPANT_ROLES).default("OBSERVER"),
});

export const kindSchema = z.object({ kind: z.enum(KINDS) });

export const transferSchema = z.object({ ownerId: z.string().min(1, "Responsável é obrigatório") });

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
