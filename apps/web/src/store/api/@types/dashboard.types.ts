import type { UserSummary } from "./common.types";
import type { LeadArrival, LeadChannel, LeadStage } from "./lead.types";

export type Dashboard = {
	period: { days: number; since: string };
	kpis: {
		newLeads: number;
		newLeadsPrev: number;
		meetings: number;
		trialsStarted: number;
		activeTrials: number;
		won: number;
		wonValue: number;
		lost: number;
		winRate: number | null;
		leadToWinRate: number | null;
		avgCycleDays: number | null;
		openLeads: number;
		pipelineValue: number;
		customersAtRisk: number;
		churnedThisMonth: number;
		nurturing: number;
	};
	funnel: { stage: LeadStage | "WON"; count: number }[];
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
	pipeline: { stage: LeadStage; count: number; value: number }[];
	sources: { source: string; count: number; won: number }[];
	channels: { channel: LeadChannel; count: number; won: number }[];
	arrivals: { howArrived: LeadArrival | null; count: number; won: number }[];
	campaigns: { campaign: { id: number; name: string }; leads: number; won: number; wonValue: number }[];
	requestedFeatures: { feature: string; leads: number; open: number; lost: number; won: number; value: number }[];
	leadsPerDay: { date: string; count: number }[];
	lostReasons: { reason: string; count: number }[];
	team: {
		user: UserSummary;
		openLeads: number;
		pipelineValue: number;
		meetings: number;
		activeTrials: number;
		won: number;
		wonValue: number;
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
