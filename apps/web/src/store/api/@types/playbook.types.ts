import type { LeadStage } from "./lead.types";

export type StepChannel = "WHATSAPP" | "CALL" | "EMAIL";
export type CadenceStep = { day: number; channel: StepChannel; title: string; message: string };

export type PlaybookCadence = {
	id: number;
	key: string;
	name: string;
	description: string | null;
	/** "start": dias contados do início; "meeting": contados da reunião agendada */
	anchor: string;
	steps: CadenceStep[];
	position: number;
	active: boolean;
};

export type ScriptItem = { id: string; text: string; hint?: string | null };
export type PlaybookScript = { id: number; stage: LeadStage; title: string; items: ScriptItem[] };

export type ObjectionStage = Exclude<LeadStage, "NEW">;
export type PlaybookObjection = {
	id: number;
	key: string | null;
	stage: ObjectionStage | null;
	title: string;
	customerSays: string | null;
	response: string;
	feature: string | null;
	active: boolean;
	/** Quantas vezes foi registrada nos leads */
	uses: number;
};

export type Playbook = { cadences: PlaybookCadence[]; scripts: PlaybookScript[]; objections: PlaybookObjection[] };

export type ObjectionPayload = Pick<PlaybookObjection, "stage" | "title" | "customerSays" | "response" | "feature"> & {
	active?: boolean;
};

export type CadenceTouch = {
	activityId: string;
	title: string | null;
	channel: StepChannel;
	message: string;
	dueAt: string | null;
	overdue: boolean;
};

export type LeadPlaybook = {
	stage: LeadStage;
	suggestion: { key: string; reason: string };
	hasUpcomingMeeting: boolean;
	vars: { nome: string; empresa: string; vendedor: string; indicador: string };
	cadences: { key: string; name: string; description: string | null; anchor: string }[];
	cadence: {
		key: string;
		name: string;
		anchor: string;
		startedAt: string;
		finished: boolean;
		doneCount: number;
		totalCount: number;
		today: CadenceTouch | null;
		next: CadenceTouch | null;
		/** A situação mudou (reunião marcada, faltou, reaberto): cadência sugerida no lugar da atual */
		switchTo: { key: string; name: string; reason: string } | null;
	} | null;
	script: { id: number; stage: LeadStage; title: string; items: ScriptItem[]; checked: string[] } | null;
	objections: (Omit<PlaybookObjection, "uses" | "key" | "active"> & { usedOnLead: number })[];
};
