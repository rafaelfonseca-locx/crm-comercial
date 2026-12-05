export type ApiResponse<T> = { success: boolean; data: T; count?: number; message?: string };

export type Role = "ADMIN" | "DIRECTOR" | "MANAGER" | "EXECUTIVE" | "SDR" | "ASSISTANT" | "LEGAL";
export type DealStage = "NEW_LEAD" | "PRE_SERVICE" | "PRESENTATION" | "PROPOSAL" | "CONTRACT";
export type DealStatus = "OPEN" | "STAND_BY" | "WON" | "DECLINED";
export type Temperature = "COLD" | "WARM" | "HOT";
export type CustomerType = "NEW" | "RETURNING";
export type DeclineReason =
	| "PRICE"
	| "NO_BUDGET"
	| "COMPETITOR"
	| "NO_RESPONSE"
	| "TIMING"
	| "NOT_FIT"
	| "INTERNAL_SOLUTION"
	| "OTHER";
export type PricingModel =
	| "SUCCESS_FEE"
	| "MINIMUM_PLUS_FEE"
	| "MONTHLY_PLUS_FEE"
	| "SETUP_MONTHLY_TERM"
	| "MONTHLY_BY_SCENARIO"
	| "UNIT_PRICE"
	| "TIERED_PERCENT"
	| "FIXED_FEE";
export type ActivityType =
	| "NOTE"
	| "CALL"
	| "EMAIL"
	| "WHATSAPP"
	| "MEETING"
	| "FOLLOW_UP"
	| "TASK"
	| "STAGE_CHANGE"
	| "SYSTEM";
export type MeetingChannel = "ONLINE" | "IN_PERSON";
export type MeetingKind = "PRESENTATION" | "ALIGNMENT" | "NEGOTIATION" | "KICKOFF" | "FOLLOW_UP" | "OTHER";
export type ProposalStatus = "DRAFT" | "SENT" | "ACCEPTED" | "REJECTED";

/** Valores decimais chegam da API como texto. */
export type Money = number | string;

export type UserSummary = { id: string; name: string; color: string; email?: string; role?: Role };

export type CurrentUser = {
	id: string;
	name: string;
	email: string;
	role: Role;
	color: string;
	active: boolean;
	mustChangePassword: boolean;
	emailOnAssigned: boolean;
	googleAccount: { email: string } | null;
};

export type TeamUser = {
	id: string;
	name: string;
	email: string;
	role: Role;
	color: string;
	active: boolean;
	createdAt: string;
	stats: { openDeals: number; openAmount: number };
};

export type Contact = {
	id: number;
	companyId: number;
	name: string;
	jobTitle: string | null;
	phone: string | null;
	email: string | null;
	birthday: string | null;
	isPrimary: boolean;
};

export type Company = {
	id: number;
	name: string;
	legalName: string | null;
	cnpj: string | null;
	segment: string | null;
	contractsQty: number | null;
	isFranchisee: boolean;
	city: string | null;
	state: string | null;
	website: string | null;
	notes: string | null;
	ownerId: string | null;
	owner: UserSummary | null;
	createdAt: string;
};

export type CompanyListItem = Company & {
	primaryContact: Contact | null;
	openDeals: number;
	wonDeals: number;
	isCustomer: boolean;
};

export type PricingFieldKind = "currency" | "percent" | "integer" | "text";
export type PricingModelInfo = {
	id: PricingModel;
	label: string;
	description: string;
	fields: { key: string; label: string; kind: PricingFieldKind }[];
};
export type PricingScenario = { label: string; monthlyValue: number };
export type Pricing = { [key: string]: number | string | PricingScenario[] | undefined; scenarios?: PricingScenario[] };

export type Service = {
	id: number;
	name: string;
	line: string;
	pricingModel: PricingModel;
	defaultPricing: Pricing;
	description: string | null;
	active: boolean;
	sortOrder: number;
	_count?: { deals: number };
};

export type NextActivity = { id: string; type: ActivityType; title: string | null; dueAt: string };

export type DealListItem = {
	id: number;
	stage: DealStage;
	status: DealStatus;
	temperature: Temperature | null;
	customerType: CustomerType;
	expectedMonth: string | null;
	expectedMonthChanges: number;
	amount: Money;
	pricing: Pricing;
	stageChangedAt: string;
	lastContactAt: string | null;
	createdAt: string;
	declineReason: DeclineReason | null;
	company: { id: number; name: string; cnpj: string | null; segment: string | null; isFranchisee: boolean };
	service: { id: number; name: string; line: string; pricingModel: PricingModel };
	contact: { id: number; name: string; phone: string | null; email: string | null } | null;
	owner: UserSummary | null;
	activities: NextActivity[];
	_count: { proposals: number };
};

export type Proposal = {
	id: string;
	dealId: number;
	version: number;
	fileName: string;
	mimeType: string;
	size: number;
	status: ProposalStatus;
	sentAt: string | null;
	validUntil: string | null;
	amount: Money | null;
	installments: number;
	conditions: string | null;
	createdAt: string;
	uploadedBy: { id: string; name: string } | null;
};

export type DealDetail = Omit<DealListItem, "company" | "service" | "contact" | "activities"> & {
	companyId: number;
	serviceId: number;
	contactId: number | null;
	ownerId: string | null;
	source: string | null;
	assumptions: string | null;
	declineNote: string | null;
	standByUntil: string | null;
	meetingAt: string | null;
	proposalSentAt: string | null;
	lastFollowUpAt: string | null;
	baseReceivedAt: string | null;
	kickoffAt: string | null;
	wonAt: string | null;
	closedAt: string | null;
	lastStatusAt: string;
	company: Company & { contacts: Contact[] };
	service: Service;
	contact: Contact | null;
	proposals: Proposal[];
	requirements: { nextStage: DealStage | null; missingForNext: string[]; missingForWon: string[] };
};

export type Activity = {
	id: string;
	dealId: number;
	type: ActivityType;
	title: string | null;
	body: string | null;
	dueAt: string | null;
	completedAt: string | null;
	createdAt: string;
	author: UserSummary | null;
	assignee: UserSummary | null;
	meetingChannel: MeetingChannel | null;
	meetingKind: MeetingKind | null;
	durationMin: number | null;
	meetingUrl: string | null;
	googleEventId: string | null;
	transcript: string | null;
	aiSummary: string | null;
};

export type AgendaItem = Activity & {
	deal: { id: number; stage: DealStage; company: { id: number; name: string }; service: { id: number; name: string } };
};

export type StageEventItem = {
	id: string;
	fromStage: DealStage | null;
	toStage: DealStage;
	fromStatus: DealStatus | null;
	toStatus: DealStatus;
	createdAt: string;
	user: { id: string; name: string } | null;
};

export type AppNotification = {
	id: string;
	type: string;
	title: string;
	body: string | null;
	link: string | null;
	readAt: string | null;
	createdAt: string;
};

export type Goal = { id: string; month: string; line: string; userId: string; amount: number };
export type StageProbabilities = Record<DealStage, number>;

export type DashboardDeal = {
	id: number;
	stage: DealStage;
	status: DealStatus;
	amount: number;
	expectedMonth: string | null;
	expectedMonthChanges: number;
	stageChangedAt: string;
	lastContactAt: string | null;
	createdAt: string;
	temperature: Temperature | null;
	company: { id: number; name: string };
	service: { id: number; name: string; line: string };
	owner: UserSummary | null;
};

export type SellerDashboard = {
	month: string;
	goal: number;
	won: number;
	wonCount: number;
	forecast: number;
	forecastCount: number;
	openAmount: number;
	openCount: number;
	tasks: { overdue: AgendaTask[]; today: AgendaTask[] };
	withoutContact: (DashboardDeal & { daysWithoutContact: number })[];
	proposalsExpiring: {
		id: string;
		version: number;
		validUntil: string;
		dealId: number;
		deal: { company: { name: string }; service: { name: string } };
	}[];
};
export type AgendaTask = Activity & { deal: { id: number; company: { name: string }; service: { name: string } } };

export type ManagerDashboard = {
	days: number;
	funnel: { stage: DealStage; count: number; amount: number; weighted: number; probability: number }[];
	conversion: { stage: DealStage; reached: number; advanced: number; rate: number | null }[];
	avgDaysInStage: { stage: DealStage; days: number | null; samples: number }[];
	cohort: { created: number; won: number; declined: number };
	stalled: (DashboardDeal & { daysInStage: number })[];
	postponed: DashboardDeal[];
	activitiesByUser: {
		user: UserSummary;
		calls: number;
		meetings: number;
		followUps: number;
		notes: number;
		total: number;
		overdue: number;
		openDeals: number;
	}[];
};

export type DirectorDashboard = {
	year: number;
	month: string;
	months: { month: string; goal: number; won: number; forecast: number }[];
	byLine: {
		line: string;
		goalMonth: number;
		wonMonth: number;
		goalYear: number;
		wonYear: number;
		forecastMonth: number;
		pipeline: number;
	}[];
	totals: {
		goalYear: number;
		wonYear: number;
		goalMonth: number;
		wonMonth: number;
		pipeline: number;
		weightedPipeline: number;
	};
	ranking: { user: UserSummary | null; amount: number; count: number }[];
	declineReasons: { reason: DeclineReason | null; count: number; amount: number }[];
};

// ---------------------------------------------------------------- Fase 2: contratos e jurídico

export type ContractStage =
	| "INITIAL_REVIEW"
	| "CLAUSE_REVIEW"
	| "AWAITING_CLIENT"
	| "AWAITING_LOCX"
	| "SIGNED"
	| "DECLINED";
export type DocumentKind = "SOCIAL_CONTRACT" | "DRAFT" | "SIGNED_CONTRACT" | "OTHER";
export type ContractFarol = "ON_TIME" | "ATTENTION" | "LATE" | "CLOSED";

export type DocumentFile = {
	id: string;
	kind: DocumentKind;
	fileName: string;
	mimeType: string;
	size: number;
	createdAt: string;
};

export type Contract = {
	id: number;
	companyId: number;
	dealId: number | null;
	ownerId: string | null;
	legalId: string | null;
	documentType: string;
	solution: string | null;
	stage: ContractStage;
	statusDetail: string | null;
	platform: string | null;
	draftRequestedAt: string | null;
	stageChangedAt: string;
	signedAt: string | null;
	registeredInLocxRe: boolean;
	registeredAt: string | null;
	notes: string | null;
	createdAt: string;
	company: { id: number; name: string; cnpj: string | null; segment: string | null };
	deal: {
		id: number;
		stage: DealStage;
		status: DealStatus;
		amount: number;
		service: { id: number; name: string; line: string };
	} | null;
	owner: UserSummary | null;
	legal: UserSummary | null;
	documents: DocumentFile[];
	daysInStage: number;
	farol: ContractFarol;
};

export type ContractEvent = {
	id: string;
	fromStage: ContractStage | null;
	toStage: ContractStage;
	note: string | null;
	createdAt: string;
	user: { id: string; name: string } | null;
};

export type ContractDetail = Contract & { events: ContractEvent[] };

export type DraftRequestInfo = { missing: string[]; contract: Contract | null };

export type AppSettings = {
	legalEmails: string[];
	contractAttentionDays: number;
	contractLateDays: number;
	proposalNoResponseDays: number;
	weeklyReportEnabled: boolean;
};

export type WeeklyReport = {
	userId: string;
	name: string;
	title: string;
	sections: { title: string; empty: string; items: { label: string; detail?: string; href?: string }[] }[];
};
