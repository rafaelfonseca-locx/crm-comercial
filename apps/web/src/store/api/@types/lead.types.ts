import type { UserSummary } from "./common.types";

export type LeadStage = "NEW" | "QUALIFICATION" | "MEETING" | "TRIAL" | "CLOSING";
/** NURTURING: em nutrição, fora do pipeline ativo, mas não é perda. */
export type LeadStatus = "OPEN" | "WON" | "LOST" | "NURTURING";
export type LeadArrival =
	| "SITE_GOOGLE"
	| "INSTAGRAM"
	| "WORKSHOP"
	| "PARTNER_REFERRAL"
	| "INTERNAL_REFERRAL"
	| "EVENT"
	| "AI_CHAT"
	| "COLD_BASE"
	| "OTHER";

export type Campaign = { id: number; name: string; active: boolean; leads: number; createdAt: string };
export type LeadTemperature = "COLD" | "WARM" | "HOT";
export type ParticipantRole = "SDR" | "CLOSER" | "ONBOARDING" | "TECHNICAL" | "OBSERVER";
export type LeadChannel = "DEMO" | "WHATSAPP" | "SITE" | "MANUAL";
/** PROSPECT: cliente em potencial (funil). PARTNER: parceiro que vende por nós e indica clientes. */
export type LeadKind = "PROSPECT" | "PARTNER";
export type BillingCycle = "MONTHLY" | "ANNUAL";
/** Acordo do parceiro: desconto para o indicado e remuneração do parceiro são opcionais. */
export type PartnerAgreementType = "REFERRAL_ONLY" | "DISCOUNT" | "COMMISSION" | "DISCOUNT_AND_COMMISSION";
export type AmountType = "PERCENT" | "FIXED";
export type CommissionType = "PERCENT" | "FIXED" | "SUBSCRIPTION_DISCOUNT";
export type CommissionStatus = "NOT_APPLICABLE" | "PENDING" | "PAID";

export type PartnerAgreement = {
	agreementType: PartnerAgreementType | null;
	discountType: AmountType | null;
	discountValue: number | null;
	discountMonths: number | null;
	commissionType: CommissionType | null;
	commissionValue: number | null;
	commissionMonths: number | null;
};
export type TrialStatus = "ACTIVE" | "CONVERTED" | "EXPIRED" | "CANCELED";
/** Saúde do cliente no pós-venda (só leads ganhos). */
export type CustomerHealth = "HEALTHY" | "ATTENTION" | "AT_RISK" | "CHURNED";

export type TrialChecklistItem = {
	id: string;
	trialId: string;
	dayOffset: number;
	title: string;
	position: number;
	done: boolean;
	doneAt: string | null;
	doneById: string | null;
	doneBy?: UserSummary | null;
};

export type Trial = {
	id: string;
	leadId: number;
	startDate: string;
	endDate: string;
	status: TrialStatus;
	accountUrl: string | null;
	notes: string | null;
	checklist: TrialChecklistItem[];
};

export type Participant = { id: string; leadId: number; userId: string; role: ParticipantRole; user: UserSummary };

export type LeadCadence = {
	startedAt: string;
	/** Toques feitos (ou pulados) */
	done: number;
	/** Toques da cadência */
	total: number;
	/** Todos os toques feitos e um dia sem resposta: sugerir marcar como perdido */
	finished: boolean;
	/** Modelo de cadência do playbook */
	key: string | null;
};

export type BulkLeadAction =
	| { action: "transfer"; ids: number[]; ownerId: string }
	| { action: "addTag"; ids: number[]; tag: string }
	| { action: "startCadence"; ids: number[] }
	| { action: "setCampaign"; ids: number[]; campaignId: number | null }
	| { action: "nurture"; ids: number[]; resumeAt: string; note?: string | null };

export type WhatsappConsent = "PENDING" | "OPTED_IN" | "OPTED_OUT" | "WRONG_NUMBER";

export type Lead = {
	id: number;
	name: string;
	email: string | null;
	phone: string | null;
	/** Aceite do WhatsApp (opt-in) e abordagem com IA */
	whatsappConsent?: WhatsappConsent;
	whatsappConsentAt?: string | null;
	whatsappConsentText?: string | null;
	aiResearch?: string | null;
	aiMessage?: string | null;
	aiMessageAt?: string | null;
	jobTitle: string | null;
	companyName: string | null;
	companySize: string | null;
	segment: string | null;
	website: string | null;
	city: string | null;
	state: string | null;
	stage: LeadStage;
	status: LeadStatus;
	kind: LeadKind;
	referredById: number | null;
	referredBy: ({ id: number; name: string; companyName: string | null } & PartnerAgreement) | null;
	internalReferrerId: string | null;
	internalReferrer: { id: string; name: string } | null;
	// Acordo (parceiro)
	agreementType: PartnerAgreementType | null;
	discountType: AmountType | null;
	discountValue: number | null;
	discountMonths: number | null;
	commissionType: CommissionType | null;
	commissionValue: number | null;
	commissionMonths: number | null;
	agreementNotes: string | null;
	referralDefaultOwnerId: string | null;
	referralDefaultOwner?: UserSummary | null;
	// Venda indicada por parceiro
	referralDiscount: number | null;
	commissionAmount: number | null;
	commissionStatus: CommissionStatus | null;
	commissionPaidAt: string | null;
	temperature: LeadTemperature | null;
	estimatedValue: number | null;
	plan: string | null;
	billingCycle: BillingCycle | null;
	notes: string | null;
	tags: string[];
	businessType: string | null;
	managementRole: string | null;
	contractsRange: string | null;
	currentTool: string | null;
	startTimeline: string | null;
	howArrived: LeadArrival | null;
	howArrivedDetail: string | null;
	campaignId: number | null;
	campaign: { id: number; name: string } | null;
	requestedFeatures: string[];
	channel: LeadChannel;
	source: string;
	utmSource: string | null;
	utmMedium: string | null;
	utmCampaign: string | null;
	conversionIdentifier: string | null;
	conversionCount: number;
	rdLeadId: string | null;
	rdPublicUrl: string | null;
	lostReason: string | null;
	health: CustomerHealth | null;
	healthUpdatedAt: string | null;
	churnReason: string | null;
	churnDetail: string | null;
	churnedAt: string | null;
	lostDetail: string | null;
	resumeAt: string | null;
	ownerId: string | null;
	owner: UserSummary | null;
	participants: Participant[];
	trial: Trial | null;
	nextActivity: { id: string; type: "TASK" | "MEETING"; title: string | null; dueAt: string | null } | null;
	/** Ganho/perdido: o responsável (ou quem marcou, se não havia responsável) */
	closedBy: UserSummary | null;
	closedMarkedBy: UserSummary | null;
	/** Cadência do playbook em andamento (toques feitos de total) */
	cadence: LeadCadence | null;
	stageChangedAt: string;
	/** Data de fechamento da venda */
	wonAt: string | null;
	lostAt: string | null;
	/** Mês previsto de fechamento (AAAA-MM) e quantas vezes foi adiado */
	expectedCloseMonth: string | null;
	expectedCloseChanges: number;
	firstContactAt: string | null;
	/** Arquivado: fora das listas e painéis, pode ser restaurado */
	archivedAt: string | null;
	archivedBy?: UserSummary | null;
	createdAt: string;
	updatedAt: string;
};

export type ProposalStatus = "DRAFT" | "SENT" | "ACCEPTED" | "REJECTED";

export type Proposal = {
	id: number;
	leadId: number;
	plan: string;
	billingCycle: BillingCycle;
	monthlyValue: number;
	discountPct: number | null;
	status: ProposalStatus;
	validUntil: string | null;
	notes: string | null;
	sentAt: string | null;
	decidedAt: string | null;
	createdBy: UserSummary | null;
	createdAt: string;
};

export type ProposalPayload = {
	plan: string;
	billingCycle: BillingCycle;
	monthlyValue: number;
	validUntil?: string | null;
	notes?: string | null;
	status?: ProposalStatus;
};

export type LeadListParams = {
	search?: string;
	stage?: LeadStage;
	status?: LeadStatus | "ALL";
	kind?: LeadKind | "ALL";
	referredById?: number;
	ownerId?: string;
	mine?: boolean;
	source?: string;
	channel?: LeadChannel;
	temperature?: LeadTemperature;
	campaignId?: number;
	/** Ids separados por vírgula (lista vinda de um número do Início) */
	ids?: string;
	/** Aba "Arquivados" */
	archived?: boolean;
	skip?: number;
	take?: number;
	orderByColumn?: string;
	orderByAsc?: boolean;
};

export type LeadPayload = Partial<{
	name: string;
	email: string | null;
	phone: string | null;
	jobTitle: string | null;
	companyName: string | null;
	companySize: string | null;
	segment: string | null;
	website: string | null;
	city: string | null;
	state: string | null;
	temperature: LeadTemperature | null;
	estimatedValue: number | null;
	plan: string | null;
	billingCycle: BillingCycle | null;
	notes: string | null;
	tags: string[];
	source: string;
	channel: LeadChannel;
	businessType: string | null;
	managementRole: string | null;
	contractsRange: string | null;
	currentTool: string | null;
	startTimeline: string | null;
	howArrived: LeadArrival | null;
	howArrivedDetail: string | null;
	campaignId: number | null;
	requestedFeatures: string[];
	ownerId: string | null;
	stage: LeadStage;
	referredById: number | null;
	internalReferrerId: string | null;
	/** AAAA-MM */
	expectedCloseMonth: string | null;
}>;

export type Partner = PartnerAgreement & {
	id: number;
	name: string;
	companyName: string | null;
	email: string | null;
	phone: string | null;
	owner: UserSummary | null;
	referralDefaultOwner: UserSummary | null;
	createdAt: string;
	stats: {
		/** Remuneração pendente (vendas ganhas) */
		pendingAmount: number;
		pendingCount: number;
		/** Remuneração paga no período pedido */
		paidAmount: number;
		referrals: number;
		open: number;
		won: number;
		lost: number;
		wonValue: number;
		lastReferralAt: string | null;
	};
};

export type StageEvent = {
	id: string;
	fromStage: LeadStage | null;
	toStage: LeadStage;
	fromStatus: LeadStatus | null;
	toStatus: LeadStatus;
	user: UserSummary | null;
	createdAt: string;
};

export type AgreementPayload = PartnerAgreement & {
	agreementType: PartnerAgreementType;
	agreementNotes: string | null;
	referralDefaultOwnerId: string | null;
};

export type CommissionPayload = {
	commissionStatus: CommissionStatus;
	commissionPaidAt?: string | null;
	commissionAmount?: number | null;
	referralDiscount?: number | null;
};

/** Pessoa da LocX que indica clientes sem acordo de parceria (ex.: Paulo → Douglas). */
export type InternalReferrer = {
	id: string;
	name: string;
	active: boolean;
	defaultOwnerId: string | null;
	defaultOwner: UserSummary | null;
	referrals: number;
};
