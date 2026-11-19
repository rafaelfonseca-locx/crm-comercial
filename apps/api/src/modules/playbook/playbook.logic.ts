import type { CadenceAnchor, CadenceKey, CadenceStep, StepChannel } from "./playbook.content.js";
import { CADENCE_KEYS } from "./playbook.content.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export type TemplateVars = { nome: string; empresa: string; vendedor: string; indicador: string };

const firstName = (value: string | null | undefined) => value?.trim().split(/\s+/)[0] ?? "";

/** Variáveis das mensagens a partir do lead: primeiro nome do contato e do vendedor. */
export function templateVars(input: {
	name: string;
	companyName?: string | null;
	sellerName?: string | null;
	referrerName?: string | null;
}): TemplateVars {
	return {
		nome: firstName(input.name) || input.name,
		empresa: input.companyName?.trim() || "sua empresa",
		vendedor: firstName(input.sellerName) || "equipe do RE Patrimonial",
		indicador: input.referrerName?.trim() || "um parceiro",
	};
}

/** Preenche {nome}, {empresa}, {vendedor} e {indicador}; variáveis desconhecidas ficam como estão. */
export function fillTemplate(text: string, vars: TemplateVars) {
	return text.replace(/\{(nome|empresa|vendedor|indicador)\}/g, (_, key: keyof TemplateVars) => vars[key]);
}

export type PlannedTouch = {
	cadenceDay: number;
	dueAt: Date;
	title: string;
	channel: StepChannel;
	template: string;
};

/**
 * Toques da cadência com data.
 * - anchor "start": cada toque no dia `day` contado do início, no mesmo horário.
 * - anchor "meeting": o primeiro toque é na hora; os demais contam da reunião
 *   (dia 0 = duas horas antes, -1 = véspera). Toques que cairiam antes do início
 *   ou depois da reunião são descartados.
 */
export function planCadence(
	cadence: { anchor: CadenceAnchor | string; steps: CadenceStep[] },
	start: Date,
	meetingAt: Date | null = null,
): PlannedTouch[] {
	const steps = [...cadence.steps].sort((a, b) => a.day - b.day);
	let touches: { step: CadenceStep; dueAt: Date }[];
	if (cadence.anchor === "meeting") {
		if (!meetingAt) throw new Error("A cadência anti-falta precisa de uma reunião agendada");
		touches = steps
			.map((step, index) => {
				if (index === 0) return { step, dueAt: start };
				const dueAt =
					step.day === 0
						? new Date(meetingAt.getTime() - 2 * HOUR_MS)
						: new Date(meetingAt.getTime() + step.day * DAY_MS);
				return { step, dueAt };
			})
			.filter((t, index) => index === 0 || (t.dueAt > start && t.dueAt <= meetingAt));
	} else {
		touches = steps.map((step) => ({ step, dueAt: new Date(start.getTime() + Math.max(0, step.day) * DAY_MS) }));
	}
	return touches.map(({ step, dueAt }) => ({
		cadenceDay: Math.floor((dueAt.getTime() - start.getTime()) / DAY_MS),
		dueAt,
		title: step.title,
		channel: step.channel,
		template: step.message,
	}));
}

export type SituationInput = {
	stage: string;
	channel: string;
	source: string;
	howArrived: string | null;
	referred: boolean;
	createdAt: Date;
	nextMeetingAt: Date | null;
	missedMeetingAt: Date | null;
	reopenedAt: Date | null;
	now?: Date;
};

const EARLY_STAGES = new Set(["NEW", "QUALIFICATION"]);
const fmt = (date: Date) =>
	date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

/** Escolhe a cadência pela situação do lead; o vendedor pode trocar manualmente. */
export function suggestCadence(input: SituationInput): { key: CadenceKey; reason: string } {
	const now = input.now ?? new Date();
	const daysSince = (date: Date) => (now.getTime() - date.getTime()) / DAY_MS;

	if (input.nextMeetingAt && input.nextMeetingAt > now) {
		return { key: CADENCE_KEYS.DEMO_SCHEDULED, reason: `Demonstração agendada para ${fmt(input.nextMeetingAt)}` };
	}
	if (input.missedMeetingAt && daysSince(input.missedMeetingAt) <= 14) {
		return { key: CADENCE_KEYS.NO_SHOW, reason: `Reunião de ${fmt(input.missedMeetingAt)} não foi concluída` };
	}
	if (input.reopenedAt && daysSince(input.reopenedAt) <= 30) {
		return { key: CADENCE_KEYS.REACTIVATION, reason: "Lead reaberto ou saindo da nutrição" };
	}
	if (EARLY_STAGES.has(input.stage)) {
		if (input.referred || input.howArrived === "PARTNER_REFERRAL" || input.howArrived === "INTERNAL_REFERRAL") {
			return { key: CADENCE_KEYS.REFERRAL, reason: "Veio por indicação" };
		}
		if (input.howArrived === "COLD_BASE" || /base fria/i.test(input.source)) {
			return { key: CADENCE_KEYS.COLD_BASE, reason: "Contato da base fria" };
		}
		if (["WHATSAPP", "SITE", "DEMO"].includes(input.channel) && daysSince(input.createdAt) <= 7) {
			return {
				key: CADENCE_KEYS.INBOUND,
				reason: input.channel === "WHATSAPP" ? "Entrou pelo WhatsApp" : "Entrou pelo site",
			};
		}
	}
	return { key: CADENCE_KEYS.RETOMADA, reason: "Lead em andamento sem resposta" };
}

const STAGE_LABELS: Record<string, string> = {
	NEW: "Novo lead",
	QUALIFICATION: "Pré-atendimento",
	MEETING: "Reunião",
	TRIAL: "Trial",
	CLOSING: "Venda",
};
const CHANNEL_LABELS: Record<string, string> = {
	DEMO: "Agendou demonstração",
	WHATSAPP: "WhatsApp",
	SITE: "Site",
	MANUAL: "Manual",
};
const ARRIVAL_LABELS: Record<string, string> = {
	SITE_GOOGLE: "Site/Google",
	INSTAGRAM: "Instagram",
	WORKSHOP: "Workshop",
	PARTNER_REFERRAL: "Indicação de parceiro",
	INTERNAL_REFERRAL: "Indicação interna",
	EVENT: "Evento",
	AI_CHAT: "ChatGPT/IA",
	COLD_BASE: "Base fria",
	OTHER: "Outro",
};

export type HandoffInput = {
	fromName: string | null;
	toName: string;
	lead: {
		name: string;
		companyName: string | null;
		stage: string;
		channel: string;
		source: string;
		businessType: string | null;
		managementRole: string | null;
		contractsRange: string | null;
		currentTool: string | null;
		startTimeline: string | null;
		howArrived: string | null;
		howArrivedDetail: string | null;
		plan: string | null;
		estimatedValue: number | null;
		requestedFeatures: string[];
	};
	notes: { body: string; createdAt: Date }[];
	meetingSummary: string | null;
	objections: string[];
};

const truncate = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** Resumo padronizado para quem assume o lead: qualificação, notas e resumo da última reunião. */
export function buildHandoffSummary(input: HandoffInput) {
	const { lead } = input;
	const lines: string[] = [];
	lines.push(`Passagem de bastão: ${input.fromName ?? "sem responsável"} → ${input.toName}`);
	lines.push(
		`${lead.companyName ? `${lead.companyName} · ` : ""}${lead.name} · etapa ${STAGE_LABELS[lead.stage] ?? lead.stage} · canal ${CHANNEL_LABELS[lead.channel] ?? lead.channel} (${lead.source})`,
	);

	const arrival = lead.howArrived
		? `${ARRIVAL_LABELS[lead.howArrived] ?? lead.howArrived}${lead.howArrivedDetail ? ` (${lead.howArrivedDetail})` : ""}`
		: null;
	const qualification: [string, string | null][] = [
		["Perfil", lead.businessType],
		["Papel na gestão", lead.managementRole],
		["Contratos", lead.contractsRange],
		["Como gerencia hoje", lead.currentTool],
		["Quando pretende começar", lead.startTimeline],
		["Como chegou", arrival],
		["Plano", lead.plan],
		["Valor mensal estimado", lead.estimatedValue === null ? null : `R$ ${lead.estimatedValue.toFixed(2)}`],
	];
	lines.push("", "Qualificação");
	for (const [label, value] of qualification) if (value) lines.push(`- ${label}: ${value}`);
	const missing = qualification.filter(([, value]) => !value).map(([label]) => label.toLowerCase());
	if (missing.length > 0) lines.push(`- Falta perguntar: ${missing.join(", ")}`);
	if (lead.requestedFeatures.length > 0) lines.push(`- Funcionalidades pedidas: ${lead.requestedFeatures.join(", ")}`);
	if (input.objections.length > 0) lines.push(`- Objeções: ${[...new Set(input.objections)].join(", ")}`);

	if (input.notes.length > 0) {
		lines.push("", "Notas recentes");
		for (const note of input.notes)
			lines.push(`- ${fmt(note.createdAt)}: ${truncate(note.body.replace(/\s+/g, " "), 280)}`);
	}
	if (input.meetingSummary) {
		lines.push("", "Resumo da última reunião", truncate(input.meetingSummary.trim(), 1500));
	}
	return lines.join("\n");
}
