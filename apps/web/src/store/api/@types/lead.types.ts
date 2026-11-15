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
	/** Dia da cadência em que o lead está (0, 2, 5 ou 10) */
	step: number;
	lastStep: number;
	/** Passou do D10 sem resposta: sugerir marcar como perdido */
	finished: boolean;
};

export type BulkLeadAction =
	| { action: "transfer"; ids: number[]; ownerId: string }
	| { action: "addTag"; ids: number[]; tag: string }
	| { action: "startCadence"; ids: number[] }
	| { action: "setCampaign"; ids: number[]; campaignId: number | null }
	| { action: "nurture"; ids: number[]; resumeAt: string; note?: string | null };

export type Lead = {
	id: number;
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
	stage: LeadStage;
	status: LeadStatus;
	kind: LeadKind;
	referredById: number | null;
	referredBy: { id: number; name: string; companyName: string | null } | null;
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
	/** Cadência de retomada D0/D2/D5/D10 em andamento */
	cadence: LeadCadence | null;
	stageChangedAt: string;
	wonAt: string | null;
	lostAt: string | null;
	createdAt: string;
	updatedAt: string;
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
}>;

export type Partner = {
	id: number;
	name: string;
	companyName: string | null;
	email: string | null;
	phone: string | null;
	owner: UserSummary | null;
	createdAt: string;
	stats: {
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
