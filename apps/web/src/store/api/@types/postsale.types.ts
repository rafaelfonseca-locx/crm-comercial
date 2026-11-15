import type { UserSummary } from "./common.types";
import type { CustomerHealth } from "./lead.types";

type LeadSummary = { id: number; name: string; companyName: string | null };

export type PostSaleTask = {
	id: string;
	leadId: number;
	title: string | null;
	dueAt: string | null;
	assignee: UserSummary | null;
	lead: LeadSummary;
};

export type PostSaleCustomer = LeadSummary & {
	plan: string | null;
	estimatedValue: number | null;
	wonAt: string | null;
	health: CustomerHealth;
	healthUpdatedAt: string | null;
	owner: UserSummary | null;
	nextTask: { id: string; title: string | null; dueAt: string | null } | null;
};

export type PostSaleChurn = LeadSummary & {
	estimatedValue: number | null;
	churnReason: string | null;
	churnDetail: string | null;
	churnedAt: string;
	owner: UserSummary | null;
};

export type PostSaleOverview = {
	counts: Record<CustomerHealth, number>;
	customers: PostSaleCustomer[];
	overdue: PostSaleTask[];
	upcoming: PostSaleTask[];
	churns: PostSaleChurn[];
};

export type CustomerHealthPayload = {
	leadId: number;
	health: CustomerHealth;
	churnReason?: string | null;
	churnDetail?: string | null;
	note?: string | null;
};
