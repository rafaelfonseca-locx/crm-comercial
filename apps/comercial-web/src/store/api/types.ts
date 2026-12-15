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
	phone2?: string | null;
	phone3?: string | null;
	dataOrigin?: string | null;
	whatsappConsent?: WhatsappConsent;
	whatsappConsentAt?: string | null;
	whatsappConsentText?: string | null;
};

export type WhatsappConsent = "PENDING" | "OPTED_IN" | "OPTED_OUT" | "WRONG_NUMBER";

export type LeadTouch = {
	id: string;
	source: string | null;
	medium: string | null;
	campaign: string | null;
	content: string | null;
	term: string | null;
	page: string | null;
	conversion: string | null;
	createdAt: string;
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
	aiResearch?: string | null;
	aiResearchAt?: string | null;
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
	proposalTemplate?: string | null;
	defaultPricing: Pricing;
	description: string | null;
	active: boolean;
	sortOrder: number;
	/** Margem prevista (%) do modelo de precificação/DRE */
	marginPercent?: number | string | null;
	_count?: { deals: number };
};

export type NextActivity = { id: string; type: ActivityType; title: string | null; dueAt: string };

export type DealListItem = {
	archivedAt?: string | null;
	eventId?: number | null;
	partnerId?: number | null;
	commissionPercent?: Money | null;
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
	aiMessage: string | null;
	aiMessageAt: string | null;
	touches: LeadTouch[];
	requirements: { nextStage: DealStage | null; missingForNext: string[]; missingForWon: string[] };
	handoff: Handoff | null;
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
	/** Reunião em que o cliente não apareceu */
	noShow?: boolean;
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

export type Goal = {
	id: string;
	month: string;
	line: string;
	userId: string;
	serviceId: number;
	amount: number;
	count: number;
};
export type GoalHistory = {
	serviceId: number;
	years: {
		year: number;
		months: { month: string; goal: number; goalCount: number; won: number; wonCount: number }[];
	}[];
};
export type StageProbabilities = Record<DealStage, number>;
export type ProbabilityMode = "default" | "historical" | "custom";
export type StageProbabilityInfo = {
	mode: ProbabilityMode;
	values: StageProbabilities;
	origin: Record<DealStage, ProbabilityMode>;
	defaults: StageProbabilities;
	history: { stage: DealStage; closed: number; won: number; rate: number | null }[];
	minSamples: number;
	historyMonths: number;
	usesDefaults: boolean;
	updatedAt: string | null;
};
export type ProbabilitySummary = Pick<StageProbabilityInfo, "mode" | "usesDefaults" | "values" | "origin">;
export type MeetingStats = {
	scheduled: number;
	held: number;
	noShow?: number;
	notHeld: number;
	upcoming: number;
	online: number;
	inPerson: number;
	noChannel: number;
	heldOnline: number;
	heldInPerson: number;
	rescheduled?: number;
};
export type MeetingStatus = "held" | "noShow" | "notHeld" | "upcoming";
export type MeetingsDashboard = {
	period: string;
	group: "week" | "month";
	stats: MeetingStats;
	previous: MeetingStats;
	series: { period: string; scheduled: number; held: number; noShow?: number; notHeld: number }[];
	byUser: {
		user: UserSummary;
		scheduled: number;
		held: number;
		noShow?: number;
		notHeld: number;
		upcoming: number;
		rescheduled: number;
	}[];
	items: {
		id: number;
		title: string;
		date: string;
		status: MeetingStatus;
		channel: string | null;
		kind: string | null;
		rescheduledCount: number;
		deal: { id: number; company: { name: string }; service: { name: string } } | null;
		user: UserSummary | null;
	}[];
};
export type StageMoney = {
	stage: DealStage;
	count: number;
	amount: number;
	weighted: number;
	probability: number;
	stalledCount: number;
	stalledAmount: number;
};
export type CohortSummary = {
	created: number;
	createdAmount: number;
	won: number;
	wonAmount: number;
	declined: number;
	declinedAmount: number;
};
export type ClientsDashboard = {
	totals: {
		clients: number;
		wonDeals: number;
		amount: number;
		avgTicket: number;
		expansionDeals: number;
		expansionAmount: number;
	};
	byService: { service: string; clients: number; deals: number; amount: number }[];
	bySegment: {
		segment: string;
		clients: number;
		wonDeals: number;
		amount: number;
		avgTicket: number;
		winRate: number | null;
		openDeals: number;
		openAmount: number;
		topServiceByDeals: string | null;
		topServiceByAmount: string | null;
		services: Record<string, { deals: number; amount: number }>;
	}[];
	byHealth: { health: CustomerHealth | null; count: number }[];
};
export type ServiceRow = {
	serviceId: number;
	service: string;
	line: string;
	won: number;
	amount: number;
	avgTicket: number;
	winRate: number | null;
	avgCycleDays: number | null;
	lost: number;
	lostAmount: number;
	topLossReason: DeclineReason | null;
	created: number;
	openCount: number;
	openAmount: number;
	weighted: number;
	prevWon: number;
	prevAmount: number;
	monthly: { month: string; won: number; amount: number }[];
	marginPercent?: number | null;
	decision?: "SCALE" | "BET" | "RETHINK" | "KEEP";
	reason?: string;
	growth?: number | null;
};
export type ServicesDashboard = { year: number; probabilities: ProbabilitySummary; services: ServiceRow[] };
export type CycleStats = { avg: number | null; median: number | null; samples: number };
export type CycleGroup = {
	name: string;
	won: CycleStats;
	lost: CycleStats;
	byStage: Record<DealStage, CycleStats>;
	slowestStage: DealStage | null;
};
export type CycleDashboard = {
	days: number;
	overall: CycleGroup | null;
	byService: CycleGroup[];
	byOwner: CycleGroup[];
	bySegment: CycleGroup[];
};
export type Arrivals = {
	days: number;
	group: "week" | "month";
	periods: { period: string; total: number; byChannel: Record<string, number> }[];
	channels: { channel: string; count: number; amount: number; won: number; wonAmount: number; previous: number }[];
	total: number;
	previousTotal: number;
};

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
	meetingsToday: {
		id: string;
		title: string | null;
		dueAt: string;
		completedAt: string | null;
		noShow: boolean;
		meetingUrl: string | null;
		meetingChannel: MeetingChannel | null;
		deal: { id: number; company: { name: string }; service: { name: string } };
	}[];
	noNextStep: DashboardDeal[];
	stalled: (DashboardDeal & { daysInStage: number; stalledLimit: number })[];
	month: string;
	goal: number;
	goalCount: number;
	won: number;
	wonCount: number;
	lastYear: { won: number; wonCount: number };
	meetings: MeetingStats;
	byStage: StageMoney[];
	probabilities: ProbabilitySummary;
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
	period: { key: string; start: string; end: string };
	objections: { label: string; count: number; resolved: number; lost: number }[];
	meetingsByUser: {
		user: UserSummary;
		total: number;
		held: number;
		noShow?: number;
		notHeld: number;
		online: number;
		inPerson: number;
		byKind: Record<string, number>;
	}[];
	bySource: {
		source: string;
		created: number;
		won: number;
		declined: number;
		wonAmount: number;
		rate: number | null;
	}[];
	byCampaign: {
		label: string;
		firstCreated: number;
		firstWon: number;
		firstWonAmount: number;
		lastCreated: number;
		lastWon: number;
	}[];
	contractsPending: {
		id: number;
		stage: ContractStage;
		stageChangedAt: string;
		daysInStage: number;
		company: { name: string };
		owner: UserSummary | null;
	}[];
	funnel: StageMoney[];
	probabilities: ProbabilitySummary;
	meetings: MeetingStats;
	meetingsPrev: MeetingStats;
	cohortPrev: CohortSummary;
	conversion: { stage: DealStage; reached: number; advanced: number; rate: number | null }[];
	avgDaysInStage: { stage: DealStage; days: number | null; samples: number }[];
	cohort: CohortSummary;
	stalled: (DashboardDeal & { daysInStage: number; stalledLimit: number })[];
	postponed: DashboardDeal[];
	activitiesByUser: {
		user: UserSummary;
		calls: number;
		meetings: number;
		followUps: number;
		notes: number;
		total: number;
		proposalsSent?: number;
		proposalsAccepted?: number;
		overdue: number;
		openDeals: number;
	}[];
	proposalsSent?: number;
};

export type DirectorDashboard = {
	year: number;
	month: string;
	probabilities: ProbabilitySummary;
	byStage: StageMoney[];
	meetings: MeetingStats;
	meetingsPrev: MeetingStats;
	months: {
		month: string;
		goal: number;
		goalCount: number;
		won: number;
		wonCount: number;
		wonPrev: number;
		wonCountPrev: number;
		forecast: number;
	}[];
	byLine: {
		line: string;
		goalMonth: number;
		wonMonth: number;
		goalYear: number;
		wonYear: number;
		goalCountYear: number;
		wonCountYear: number;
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
		goalCountYear: number;
		wonCountYear: number;
		goalCountMonth: number;
		wonCountMonth: number;
		wonPrevYtd: number;
		wonCountPrevYtd: number;
		wonPrevYear: number;
		wonPrevMonth: number;
		createdYtd: number;
		createdPrevYtd: number;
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
	slaFirstContactHours?: number;
	slaFirstMeetingDays?: number;
	weeklyReportEnabled: boolean;
	rdStatusField: string;
	rdSyncEnabled: boolean;
	rdUpdateFunnel: boolean;
	rdLeadConversions: string[];
	outreachBaseUrl: string;
	outreachSenders: string[];
	outreachDailyCap: number;
};

export type RdStatus = {
	configured: boolean;
	connected: boolean;
	connectedAt: string | null;
	callbackUrl: string;
	statusField: string;
	syncEnabled: boolean;
	logs: { id: string; status: string; message: string; dealId: number | null; createdAt: string }[];
};

export type OutreachResult = {
	research: string;
	researchAt: string;
	message: string;
	messageAt: string;
	suggestedService: string;
};

export type SenderSummary = {
	sender: string;
	contacts: number;
	sent: number;
	sentToday: number;
	optedIn: number;
	optedOut: number;
	wrong: number;
	replied: number;
};

export type QueueImportSummary = {
	rows: number;
	updated: number;
	skipped: number;
	optedIn: number;
	optedOut: number;
	wrong: number;
	questions: number;
	errors: string[];
	applied: boolean;
};

export type WeeklyReport = {
	userId: string;
	name: string;
	title: string;
	sections: { title: string; empty: string; items: { label: string; detail?: string; href?: string }[] }[];
};

// ---------- Fase 3: carteira, prospecção e visões ----------
export type CustomerHealth = "HEALTHY" | "ADEQUATE_USE" | "ATTENTION" | "AT_RISK" | "CANCELED";

export type PortfolioCompany = {
	id: number;
	name: string;
	segment: string | null;
	cnpj: string | null;
	customerSince: string | null;
	health: CustomerHealth | null;
	healthAction: string | null;
	nextStep: string | null;
	nextStepAt: string | null;
	healthUpdatedAt: string | null;
	owner: UserSummary | null;
	primaryContact: { name: string; phone: string | null; email: string | null; birthday: string | null } | null;
	services: string[];
	wonAmount: number;
	openDeals: number;
	lastSignedAt: string | null;
	pendingContracts: number;
};

export type HealthEvent = {
	id: string;
	health: CustomerHealth;
	action: string | null;
	nextStep: string | null;
	note: string | null;
	createdAt: string;
	user: { id: string; name: string } | null;
};

export type ProspectStatus = "NEW" | "CONTACTING" | "QUALIFIED" | "HANDED_OFF" | "DISCARDED";
export type AttemptChannel = "CALL" | "WHATSAPP" | "EMAIL" | "LINKEDIN" | "VISIT" | "EVENT" | "OTHER";
export type AttemptOutcome =
	| "NO_ANSWER"
	| "CALL_BACK"
	| "INTERESTED"
	| "NOT_INTERESTED"
	| "WRONG_CONTACT"
	| "MEETING_SET";

export type Prospect = {
	id: number;
	status: ProspectStatus;
	category: string | null;
	source: string | null;
	notes: string | null;
	lastAttemptAt: string | null;
	nextAttemptAt: string | null;
	handedOffAt: string | null;
	discardReason: string | null;
	aiMessage: string | null;
	aiMessageAt: string | null;
	company: {
		id: number;
		name: string;
		segment: string | null;
		cnpj: string | null;
		contractsQty: number | null;
		website: string | null;
		aiResearch: string | null;
		aiResearchAt: string | null;
	};
	contact: (Contact & { jobTitle: string | null }) | null;
	owner: UserSummary | null;
	executive: UserSummary | null;
	service: { id: number; name: string } | null;
	deal: { id: number; stage: DealStage; status: DealStatus } | null;
	_count: { attempts: number };
};

export type ProspectAttempt = {
	id: string;
	channel: AttemptChannel;
	outcome: AttemptOutcome;
	note: string | null;
	createdAt: string;
	user: { id: string; name: string } | null;
};

export type ProspectDetail = Prospect & { attempts: ProspectAttempt[] };

export type ViewSubject = "deals" | "meetings" | "tasks" | "contracts" | "companies";
export type ViewMeasure =
	| "count"
	| "amount"
	| "weighted"
	| "wonAmount"
	| "avgTicket"
	| "avgDays"
	| "cycleDays"
	| "stageDays"
	| "conversion";
export type ViewChart =
	| "number"
	| "bars"
	| "hbars"
	| "stacked"
	| "line"
	| "area"
	| "pie"
	| "donut"
	| "funnel"
	| "heatmap"
	| "table";
export type ViewConfig = {
	subject: ViewSubject;
	measure: ViewMeasure;
	groupBy: string;
	breakdownBy?: string;
	chart: ViewChart;
	dateField: "createdAt" | "wonAt" | "closedAt" | "expectedMonth";
	period: { from?: string; to?: string; lastDays?: number };
	filters: {
		serviceIds?: number[];
		lines?: string[];
		ownerIds?: string[];
		statuses?: string[];
		customerType?: CustomerType;
		franchisee?: boolean;
	};
};
export type ViewGroup = {
	key: string;
	label: string;
	value: number;
	count: number;
	series?: Record<string, { value: number; count: number }>;
};
export type ViewResult = {
	groups: ViewGroup[];
	series: { key: string; label: string }[];
	total: number;
	count: number;
	drill?: {
		id: number | string;
		label: string;
		link: string;
		amount: number | null;
		group: string;
		series?: string;
	}[];
};
export type SavedView = {
	id: string;
	name: string;
	shared: boolean;
	pinned: boolean;
	config: ViewConfig;
	owner: UserSummary;
	updatedAt: string;
};

export type CascadeBucket = { count: number; amount: number };
export type Cascade = {
	month: string;
	start: CascadeBucket;
	entered: CascadeBucket;
	won: CascadeBucket;
	lost: CascadeBucket;
	postponed: CascadeBucket;
	end: CascadeBucket;
	postponementRate: number;
	expectedInMonth: number;
};

// ---------- Fase 4: cadências, trial, eventos, parceiros e playbook ----------
export type CadenceStatus = "ACTIVE" | "RESPONDED" | "DONE" | "SWITCHED" | "CANCELED";
export type CadenceTouch = {
	id: string;
	title: string | null;
	type: ActivityType;
	dueAt: string | null;
	completedAt: string | null;
	cadenceStep: number | null;
	body: string | null;
};
export type DealCadence = {
	id: string;
	key: string;
	name: string;
	status: CadenceStatus;
	doneSteps: number;
	totalSteps: number;
	endedReason: string | null;
	startedAt: string;
	endedAt: string | null;
	/** Pausada até esta data porque o vendedor falou direto com o cliente */
	pausedUntil: string | null;
	pausedReason: string | null;
	startedBy: { id: string; name: string } | null;
	activities: CadenceTouch[];
};
export type CadenceDefinition = {
	key: string;
	name: string;
	description: string;
	steps: { afterDays: number; channel: "CALL" | "WHATSAPP" | "EMAIL"; title: string }[];
};
export type CadenceSummary = {
	active: DealCadence | null;
	history: DealCadence[];
	suggestion: string | null;
	definitions: CadenceDefinition[];
};
export type TouchMessage = {
	channel: "CALL" | "WHATSAPP" | "EMAIL";
	title: string;
	message: string;
	phone: string | null;
	email: string | null;
};

export type TrialStatus = "ACTIVE" | "CONVERTED" | "NOT_CONVERTED" | "CANCELED";
export type DealTrial = {
	id: number;
	dealId: number;
	startsAt: string;
	endsAt: string;
	status: TrialStatus;
	accessed: boolean;
	accessedAt: string | null;
	usersCount: number | null;
	notes: string | null;
};

export type EventInput = {
	name: string;
	startsAt?: string | null;
	endsAt?: string | null;
	state?: string | null;
	city?: string | null;
	kind?: string | null;
	segment?: string | null;
	site?: string | null;
	ticketInfo?: string | null;
	schedule?: string | null;
	team?: string | null;
	attending: boolean;
	ticketCost: number;
	travelCost: number;
	hotelCost: number;
	otherCost: number;
	notes?: string | null;
};
export type EventItem = EventInput & {
	id: number;
	cost: number;
	leads: number;
	deals: number;
	won: number;
	wonAmount: number;
	roi: number | null;
};

export type PartnerKind = "INDICATOR" | "RESELLER" | "ALLIANCE" | "OTHER";
export type PartnerInput = {
	name: string;
	kind: PartnerKind;
	document?: string | null;
	contactName?: string | null;
	email?: string | null;
	phone?: string | null;
	commissionPercent: number;
	notes?: string | null;
	active: boolean;
};
export type Partner = PartnerInput & {
	id: number;
	deals: number;
	openDeals: number;
	won: number;
	wonAmount: number;
	pending: number;
	paid: number;
};
export type CommissionStatus = "PENDING" | "APPROVED" | "PAID" | "CANCELED";
export type Commission = {
	id: number;
	baseAmount: Money;
	percent: Money;
	amount: Money;
	status: CommissionStatus;
	dueAt: string | null;
	paidAt: string | null;
	notes: string | null;
	partner: { id: number; name: string };
	deal: {
		id: number;
		wonAt: string | null;
		company: { name: string };
		service: { name: string };
		owner: UserSummary | null;
	};
};

export type PlaybookKind = "SCRIPT" | "OBJECTION" | "TIP" | "CHECKLIST" | "MATERIAL";
export type PlaybookItem = {
	id: number;
	kind: PlaybookKind;
	title: string;
	body: string;
	serviceId: number | null;
	line: string | null;
	stage: DealStage | null;
	/** Link do material de apoio */
	url?: string | null;
	sortOrder: number;
	active: boolean;
	service?: { id: number; name: string } | null;
	_count?: { objections: number };
};
export type DealObjection = {
	id: string;
	text: string;
	resolved: boolean;
	createdAt: string;
	user: { id: string; name: string } | null;
	playbookItem: { id: number; title: string } | null;
};
export type DealPlaybook = {
	stage: DealStage;
	guides: PlaybookItem[];
	materials?: PlaybookItem[];
	objections: PlaybookItem[];
	registered: DealObjection[];
};

// ---------------------------------------------------------------- Handoff, investimentos e indicadores novos

export type HandoffScopeStatus = "PENDING" | "FULL" | "PARTIAL" | "NOT_DELIVERED";
export type Handoff = {
	id: string;
	dealId: number;
	scope: string;
	promisedAt: string;
	successFeeEstimate: number | string;
	specialConditions: string | null;
	deliveryOwner: string;
	marginPlanned: number | string | null;
	scopeStatus: HandoffScopeStatus;
	deliveryNote: string | null;
	startedAt: string | null;
	deliveredAt: string | null;
	successFeeActual: number | string | null;
	marginActual: number | string | null;
	satisfaction: number | null;
	satisfactionNote: string | null;
};
export type HandoffPromiseInput = {
	scope: string;
	promisedAt: string;
	successFeeEstimate: number;
	specialConditions?: string | null;
	deliveryOwner: string;
	marginPlanned?: number | null;
};
export type HandoffDeliveryInput = {
	scopeStatus?: HandoffScopeStatus;
	deliveryNote?: string | null;
	startedAt?: string | null;
	deliveredAt?: string | null;
	successFeeActual?: number | null;
	marginActual?: number | null;
	satisfaction?: number | null;
	satisfactionNote?: string | null;
};

export type InvestmentKind = "MARKETING" | "SALES_TEAM" | "PRODUCT" | "EVENT" | "OTHER";
export type Investment = {
	id: string;
	month: string;
	kind: InvestmentKind;
	channel: string;
	serviceId: number | null;
	service: { id: number; name: string } | null;
	amount: number | string;
	notes: string | null;
};
export type InvestmentInput = {
	month: string;
	kind: InvestmentKind;
	channel: string;
	serviceId: number | null;
	amount: number;
	notes?: string | null;
};

export type InsightDeal = {
	id: number;
	stage: DealStage;
	status: DealStatus;
	amount: number;
	expectedMonth: string | null;
	stageChangedAt: string;
	createdAt: string;
	company: { id: number; name: string };
	service: { id: number; name: string; line: string };
	owner: UserSummary | null;
};

export type SlaGroup = {
	name: string;
	leads: number;
	responded: number;
	medianResponseHours: number | null;
	withinSla: number | null;
	withMeeting: number;
	medianDaysToMeeting: number | null;
	meetingWithinTarget: number | null;
	meetingRate: number | null;
};
export type SlaDashboard = {
	period: string;
	targetHours: number;
	targetDays: number;
	total: Omit<SlaGroup, "name">;
	byOwner: SlaGroup[];
	byChannel: SlaGroup[];
	byService: SlaGroup[];
	breached: { id: number; hoursWaiting: number; deal?: InsightDeal }[];
};

export type HygieneRates = {
	open: number;
	noNextStep: number | null;
	noAmount: number | null;
	noExpectedMonth: number | null;
	stalled: number | null;
	clean: number | null;
};
export type HygieneDeal = InsightDeal & { daysInStage: number | null; stalledLimit: number };
export type HygieneDashboard = {
	total: HygieneRates;
	byOwner: (HygieneRates & { ownerId: string | null; user: UserSummary | null })[];
	lists: Record<"noNextStep" | "noAmount" | "noExpectedMonth" | "stalled", HygieneDeal[]>;
	wonWithoutHandoff: (InsightDeal & { wonAt: string })[];
};

export type LossRow = { name: string; total: number; amount: number; reasons: Record<string, number> };
export type LossesDashboard = {
	period: string;
	total: number;
	reasons: { reason: string; count: number; amount: number }[];
	byService: LossRow[];
	bySegment: LossRow[];
	byOwner: LossRow[];
};

export type RevenueParts = { recurring: number; delivery: number; successFee: number };
export type ForecastMonth = {
	month: string;
	committed: RevenueParts;
	weighted: RevenueParts;
	gross: RevenueParts;
	contracted: number;
	goal: number;
};
export type ForecastDashboard = {
	start: string;
	probabilities: { mode: ProbabilityMode; usesDefaults: boolean; values: StageProbabilities };
	months: ForecastMonth[];
	horizons: (Omit<ForecastMonth, "month"> & { months: number })[];
	realized: RevenueParts & {
		year: number;
		goal: number;
		total: number;
		byMonth: (RevenueParts & { month: string; goal: number })[];
	};
	noExpectedMonth: number;
	topDeals: (InsightDeal & { weighted: number; successFee: number; month: string })[];
};

export type CoverageDashboard = {
	scope: string;
	months: string[];
	goal: number;
	won: number;
	goalRemaining: number;
	qualifiedAmount: number;
	qualifiedCount: number;
	weightedAmount: number;
	ratio: number | null;
	weightedRatio: number | null;
	top5Share: number | null;
	top10Share: number | null;
	topCompanies: { companyId: number; company: string; amount: number; deals: number; share: number }[];
	topDeals: (InsightDeal & { weighted: number })[];
	withoutExpectedMonth: number;
};

export type AcquisitionDashboard = {
	months: string[];
	cost: number;
	acquisitionCost: number;
	newClients: number;
	cac: number | null;
	avgMonthlyRevenue: number | null;
	paybackMonths: number | null;
	byKind: { kind: string; amount: number }[];
	byChannel: {
		channel: string;
		cost: number;
		wins: number;
		newClients: number;
		revenue: number;
		cac: number | null;
		roi: number | null;
	}[];
	byProduct: {
		serviceId: number;
		service: string;
		invested: number;
		revenue: number;
		returned: number;
		usesMargin: boolean;
		remaining: number;
		paidBack: boolean;
		salesToBreakEven: number | null;
		series: { month: string; invested: number; returned: number }[];
	}[];
	hasCosts: boolean;
};

export type ConcentrationDashboard = {
	total: number;
	clients: number;
	top1Share: number | null;
	top5Share: number | null;
	top10Share: number | null;
	topClients: { companyId: number; company: string; amount: number; deals: number; share: number }[];
	newRevenue: number;
	expansionRevenue: number;
	previousClients: number;
	retention: number | null;
	repurchase: number | null;
	canceled: number;
};

export type HandoffStats = {
	total: number;
	pending: number;
	scope: { full: number; partial: number; notDelivered: number; fullRate: number | null };
	deadline: {
		delivered: number;
		onTimeRate: number | null;
		late: number;
		avgSlipDays: number | null;
		avgLeadTimeDays: number | null;
	};
	successFee: {
		samples: number;
		estimated: number;
		actual: number;
		accuracy: number | null;
		pendingEstimate: number;
	};
	margin: { samples: number; planned: number | null; actual: number | null };
	satisfaction: { samples: number; average: number | null; nps: number | null };
};
export type HandoffsDashboard = HandoffStats & {
	byService: (HandoffStats & { service: string })[];
	pending: { id: string; promisedAt: string; deliveryOwner: string; late: boolean; deal: InsightDeal }[];
};
