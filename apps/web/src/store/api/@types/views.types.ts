export type ViewSubject = "leads" | "meetings" | "tasks";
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
	dateField: "createdAt" | "wonAt" | "lostAt" | "expectedCloseMonth";
	period: { from?: string; to?: string; lastDays?: number };
	filters: { ownerIds?: string[]; statuses?: string[]; campaignIds?: number[] };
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
	owner: { id: string; name: string };
	ownerId: string;
	updatedAt: string;
};
