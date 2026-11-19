import type { BillingCycle } from "./lead.types";

type Person = { id: string; name: string };

export type DocumentKey =
	| "GENERAL"
	| "ANNEX_I_SLA"
	| "ANNEX_II_PRIVACY"
	| "ANNEX_III_COMMERCIAL"
	| "ANNEX_IV_REQUIREMENTS";

export type TermsDocumentVersion = {
	id: string;
	documentKey: DocumentKey;
	version: string;
	url: string;
	effectiveAt: string;
	notes: string | null;
	createdAt: string;
	createdBy: Person | null;
};

export type TermsDocument = {
	key: DocumentKey;
	title: string;
	position: number;
	/** Versão em vigor (a mais recente com vigência até hoje) */
	current: TermsDocumentVersion | null;
	/** Versões com vigência futura, da mais próxima para a mais distante */
	upcoming: TermsDocumentVersion[];
	previous: TermsDocumentVersion[];
};

export type PlanTerms = {
	name: string;
	position: number;
	/** null = sob consulta */
	monthlyPrice: number | null;
	annualPrice: number | null;
	/** null = sob medida */
	maxUsers: number | null;
	maxContracts: number | null;
	features: string[];
	excluded: string[];
	support: string | null;
	updatedAt: string;
	updatedBy: Person | null;
};

export type PaymentMethod = "CARD" | "PIX" | "BOLETO";

export type CommercialTerms = {
	preferredPaymentMethod: PaymentMethod;
	monthlyRecurringCard: boolean;
	annualRecurringCard: boolean;
	annualUpfrontPix: boolean;
	annualUpfrontCard: boolean;
	adjustmentIndex: string;
	adjustmentEveryMonths: number;
	autoRenewal: boolean;
	renewalNoticeDays: number;
	optOutFromDays: number;
	optOutUntilDays: number;
	monthlyCancelNoticeBusinessDays: number;
	monthlyCancelPenalty: boolean;
	annualRefund: boolean;
	upgradeProRata: boolean;
	downgradeNextCycle: boolean;
	notes: string | null;
};

export type CampaignPrice = { planName: string; billingCycle: BillingCycle; price: number };
export type CampaignPrices = { id: number; name: string; active: boolean; prices: CampaignPrice[] };

export type TermsOverview = {
	documents: TermsDocument[];
	plans: PlanTerms[];
	commercial: { rules: CommercialTerms; updatedAt: string | null; updatedBy: Person | null };
	campaigns: CampaignPrices[];
};

export type PlanTermsPayload = Pick<
	PlanTerms,
	"monthlyPrice" | "annualPrice" | "maxUsers" | "maxContracts" | "features" | "excluded" | "support"
> & { name: string };

export type DocumentVersionPayload = {
	key: DocumentKey;
	version: string;
	url: string;
	effectiveAt: string;
	notes?: string | null;
};
