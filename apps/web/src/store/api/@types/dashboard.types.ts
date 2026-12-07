import type { UserSummary } from "./common.types";
import type { CustomerHealth, LeadArrival, LeadChannel, LeadStage } from "./lead.types";

type Ids = number[];

export type StageProbabilities = Record<LeadStage, number>;

export type Goal = { userId: string; sales: number; revenue: number };

export type Dashboard = {
	period: { days: number; since: string };
	kpis: {
		newLeads: number;
		newLeadsPrev: number;
		meetings: number;
		meetingsPrev: number;
		trialsStarted: number;
		trialsStartedPrev: number;
		activeTrials: number;
		won: number;
		wonPrev: number;
		wonValue: number;
		wonValuePrev: number;
		lost: number;
		lostPrev: number;
		winRate: number | null;
		winRatePrev: number | null;
		leadToWinRate: number | null;
		avgCycleDays: number | null;
		avgCycleDaysPrev: number | null;
		openLeads: number;
		pipelineValue: number;
		customersAtRisk: number;
		churnedThisMonth: number;
		nurturing: number;
	};
	kpiIds: {
		newLeads: Ids;
		meetings: Ids;
		trialsStarted: Ids;
		activeTrials: Ids;
		won: Ids;
		lost: Ids;
		closed: Ids;
		open: Ids;
	};
	goals: {
		month: string;
		dayOfMonth: number;
		daysInMonth: number;
		rows: {
			user: UserSummary;
			targetSales: number;
			targetRevenue: number;
			sales: number;
			revenue: number;
			ids: Ids;
		}[];
	};
	forecast: {
		probabilities: StageProbabilities;
		stages: {
			stage: LeadStage;
			probability: number;
			count: number;
			value: number;
			weighted: number;
			expectedDeals: number;
			ids: Ids;
		}[];
		weighted: number;
		expectedDeals: number;
		mrr: number;
		mrrAtStart: number;
		arr: number;
		customers: number;
		customerIds: Ids;
		/** Leads em aberto com previsão de fechar neste mês */
		expectedThisMonth: { count: number; value: number; ids: Ids };
		/** Previsão já vencida (mês anterior ao atual) */
		overdueExpected: { count: number; ids: Ids };
		/** Adiados duas vezes ou mais */
		postponed: { count: number; ids: Ids };
	};
	firstContact: FirstContactStats & {
		slaMinutes: number;
		rows: (FirstContactStats & { user: UserSummary })[];
	};
	velocity: {
		stage: LeadStage;
		exits: number;
		avgDays: number | null;
		advanced: number;
		dropped: number;
		conversion: number | null;
		ids: Ids;
		advancedIds: Ids;
		droppedIds: Ids;
	}[];
	stuck: {
		rows: {
			stage: LeadStage;
			exits: number;
			conversion: number | null;
			dropRate: number | null;
			avgDays: number | null;
			openNow: number;
			staleNow: number;
			openIds: Ids;
			staleIds: Ids;
		}[];
		biggestLoss: LeadStage | null;
		slowest: LeadStage | null;
	};
	origins: {
		source: string | null;
		medium: string | null;
		campaign: string | null;
		leads: number;
		won: number;
		wonValue: number;
		ids: Ids;
		wonIds: Ids;
	}[];
	activity: {
		weekStart: string;
		/** Dias sem toque para contar como parado, por etapa */
		staleDays: Record<LeadStage, number>;
		rows: {
			user: UserSummary;
			contacts: number;
			contactsPrev: number;
			leadsTouched: number;
			cadences: number;
			stale: number;
			ids: { contacts: Ids; cadences: Ids; stale: Ids };
		}[];
		totals: { contacts: number; contactsPrev: number; cadences: number; stale: number; unassignedStale: number };
		ids: { cadences: Ids; stale: Ids; unassignedStale: Ids };
	};
	trials: {
		started: number;
		accessed: number;
		notAccessed: number;
		active: number;
		decided: number;
		converted: number;
		conversion: number | null;
		avgDaysToDecision: number | null;
		ids: { started: Ids; accessed: Ids; notAccessed: Ids; decided: Ids; converted: Ids };
		prev: { started: number; conversion: number | null; avgDaysToDecision: number | null };
	};
	partners: {
		partner: { id: number; name: string; companyName: string | null };
		referrals: number;
		won: number;
		wonValue: number;
		pendingCommission: number;
		ids: Ids;
		wonIds: Ids;
		pendingIds: Ids;
	}[];
	postSale: {
		health: { health: CustomerHealth | null; count: number; value: number; ids: Ids }[];
		churned: number;
		churnedPrev: number;
		churnedValue: number;
		churnedIds: Ids;
		churnReasons: { reason: string; count: number; ids: Ids }[];
	};
	funnel: { stage: LeadStage | "WON"; count: number; ids: Ids }[];
	wonDeals: {
		id: number;
		name: string;
		companyName: string | null;
		plan: string | null;
		billingCycle: "MONTHLY" | "ANNUAL" | null;
		value: number | null;
		wonAt: string;
		closedBy: UserSummary | null;
		cycleDays: number | null;
	}[];
	pipeline: { stage: LeadStage; count: number; value: number; ids: Ids }[];
	sources: { source: string; count: number; won: number; ids: Ids; wonIds: Ids }[];
	channels: { channel: LeadChannel; count: number; won: number; ids: Ids; wonIds: Ids }[];
	arrivals: { howArrived: LeadArrival | null; count: number; won: number; ids: Ids; wonIds: Ids }[];
	campaigns: {
		campaign: { id: number; name: string };
		leads: number;
		won: number;
		wonValue: number;
		ids: Ids;
		wonIds: Ids;
	}[];
	requestedFeatures: {
		feature: string;
		leads: number;
		open: number;
		lost: number;
		won: number;
		value: number;
		ids: Ids;
		openIds: Ids;
		lostIds: Ids;
	}[];
	leadsPerDay: { date: string; count: number }[];
	lostReasons: { reason: string; count: number; ids: Ids }[];
	team: {
		user: UserSummary;
		openLeads: number;
		pipelineValue: number;
		meetings: number;
		activeTrials: number;
		won: number;
		wonValue: number;
		ids: { open: Ids; meetings: Ids; trials: Ids; won: Ids };
	}[];
	trialsEnding: {
		id: string;
		startDate: string;
		endDate: string;
		checklistDone: number;
		checklistTotal: number;
		lead: {
			id: number;
			name: string;
			companyName: string | null;
			estimatedValue: number | null;
			owner: UserSummary | null;
		};
	}[];
	myAgenda: { overdue: number; today: number };
};

export type RdIntegration = {
	webhookUrl: string | null;
	calWebhookUrl: string | null;
	assignmentMode: "ROUND_ROBIN" | "UNASSIGNED";
	leadConversions: string[];
	rdApi: { configured: boolean; connected: boolean; connectedAt: string | null };
	received30d: number;
	calBookings30d: number;
	lastReceivedAt: string | null;
	calLastReceivedAt: string | null;
	logs: {
		id: string;
		source: "rd-station" | "cal.com" | "rd-sync";
		conversion: string | null;
		status: "PROCESSED" | "UPDATED" | "IGNORED" | "ERROR";
		message: string | null;
		leadId: number | null;
		email: string | null;
		createdAt: string;
	}[];
};

export type FirstContactStats = {
	total: number;
	contacted: number;
	medianMinutes: number | null;
	withinSla: number;
	withinSlaRate: number | null;
	pending: number;
	pendingIds: Ids;
};
