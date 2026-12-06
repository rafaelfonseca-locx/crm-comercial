import type { Prisma, PrismaClient } from "@prisma/client";
import type { AuthUser } from "../../lib/auth.js";
import { notFound } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { cadenceProgress } from "../leads/cadence.js";
import {
	CADENCE_KEYS,
	type CadenceStep,
	PLAYBOOK_CADENCES,
	PLAYBOOK_OBJECTIONS,
	PLAYBOOK_SCRIPTS,
	type ScriptItem,
} from "./playbook.content.js";
import { buildHandoffSummary, fillTemplate, suggestCadence, templateVars } from "./playbook.logic.js";
import { cadenceStepsSchema, scriptItemsSchema } from "./playbook.schemas.js";

type Db = Prisma.TransactionClient | PrismaClient;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Cadências ligadas a um acontecimento: quando a situação aponta para uma delas, sugere a troca. */
const SITUATION_EVENT_KEYS = new Set<string>([
	CADENCE_KEYS.DEMO_SCHEDULED,
	CADENCE_KEYS.NO_SHOW,
	CADENCE_KEYS.REACTIVATION,
]);

let seeded = false;

/** Grava o conteúdo inicial nas tabelas do playbook que ainda estão vazias. */
export async function ensurePlaybookSeeded(db: Db = prisma) {
	if (seeded) return;
	const [cadences, scripts, objections] = await Promise.all([
		db.playbookCadence.count(),
		db.playbookScript.count(),
		db.playbookObjection.count(),
	]);
	if (cadences === 0) {
		await db.playbookCadence.createMany({
			data: PLAYBOOK_CADENCES.map((c, position) => ({ ...c, position, steps: c.steps })),
			skipDuplicates: true,
		});
	}
	if (scripts === 0) {
		await db.playbookScript.createMany({ data: PLAYBOOK_SCRIPTS, skipDuplicates: true });
	}
	if (objections === 0) {
		await db.playbookObjection.createMany({
			data: PLAYBOOK_OBJECTIONS.map((o, position) => ({ ...o, position, feature: o.feature ?? null })),
			skipDuplicates: true,
		});
	}
	seeded = true;
}

export function parseSteps(value: Prisma.JsonValue): CadenceStep[] {
	const parsed = cadenceStepsSchema.safeParse(value);
	return parsed.success ? parsed.data : [];
}

export function parseItems(value: Prisma.JsonValue): ScriptItem[] {
	const parsed = scriptItemsSchema.safeParse(value);
	return parsed.success ? parsed.data : [];
}

/** Modelo de cadência pela chave: o do banco (editado pela gestão) ou, sem ele, o conteúdo inicial. */
export async function getCadenceTemplate(db: Db, key: string) {
	const row = await db.playbookCadence.findUnique({ where: { key } });
	if (row) return { key: row.key, name: row.name, anchor: row.anchor, steps: parseSteps(row.steps) };
	const fallback = PLAYBOOK_CADENCES.find((c) => c.key === key);
	return fallback ? { key: fallback.key, name: fallback.name, anchor: fallback.anchor, steps: fallback.steps } : null;
}

/** Situação do lead para escolher a cadência: reunião agendada, falta, reabertura, canal e origem. */
export async function loadSituation(db: Db, leadId: number, now = new Date()) {
	const lead = await db.lead.findUnique({
		where: { id: leadId },
		select: {
			stage: true,
			channel: true,
			source: true,
			howArrived: true,
			referredById: true,
			internalReferrerId: true,
			createdAt: true,
		},
	});
	if (!lead) throw notFound("Lead");
	const nextMeeting = await db.activity.findFirst({
		where: { leadId, type: "MEETING", completedAt: null, dueAt: { gt: now } },
		orderBy: { dueAt: "asc" },
		select: { dueAt: true },
	});
	// Reunião que passou sem ser concluída e sem transcrição, com o lead ainda antes do trial
	const missedMeeting = ["NEW", "QUALIFICATION", "MEETING"].includes(lead.stage)
		? await db.activity.findFirst({
				where: {
					leadId,
					type: "MEETING",
					completedAt: null,
					transcript: null,
					aiSummary: null,
					dueAt: { lt: now, gte: new Date(now.getTime() - 14 * DAY_MS) },
				},
				orderBy: { dueAt: "desc" },
				select: { dueAt: true },
			})
		: null;
	const reopened = await db.stageEvent.findFirst({
		where: { leadId, toStatus: "OPEN", fromStatus: { in: ["LOST", "NURTURING"] } },
		orderBy: { createdAt: "desc" },
		select: { createdAt: true },
	});
	const nextMeetingAt = nextMeeting?.dueAt ?? null;
	return {
		nextMeetingAt,
		suggestion: suggestCadence({
			stage: lead.stage,
			channel: lead.channel,
			source: lead.source,
			howArrived: lead.howArrived,
			referred: Boolean(lead.referredById || lead.internalReferrerId),
			createdAt: lead.createdAt,
			nextMeetingAt,
			missedMeetingAt: missedMeeting?.dueAt ?? null,
			reopenedAt: reopened?.createdAt ?? null,
			now,
		}),
	};
}

/** Variáveis das mensagens do lead: contato, empresa, responsável (ou quem está usando) e quem indicou. */
export async function leadTemplateVars(db: Db, leadId: number, fallbackSeller?: string | null) {
	const lead = await db.lead.findUnique({
		where: { id: leadId },
		select: {
			name: true,
			companyName: true,
			owner: { select: { name: true } },
			referredBy: { select: { name: true, companyName: true } },
			internalReferrer: { select: { name: true } },
		},
	});
	if (!lead) throw notFound("Lead");
	return templateVars({
		name: lead.name,
		companyName: lead.companyName,
		sellerName: lead.owner?.name ?? fallbackSeller ?? null,
		referrerName: lead.internalReferrer?.name ?? lead.referredBy?.companyName ?? lead.referredBy?.name ?? null,
	});
}

/** Etapa cujo roteiro vale para o lead: lead novo usa o da qualificação; trial usa o checklist do trial. */
export function scriptStageFor(stage: string) {
	if (stage === "NEW" || stage === "QUALIFICATION") return "QUALIFICATION" as const;
	if (stage === "MEETING" || stage === "CLOSING") return stage;
	return null;
}

type CadenceMeta = { channel?: string; template?: string };

/** Tudo o que o painel "Próximo passo" precisa para o lead. */
export async function leadPlaybook(leadId: number, user: AuthUser, now = new Date()) {
	await ensurePlaybookSeeded();
	const lead = await prisma.lead.findUnique({
		where: { id: leadId },
		select: {
			stage: true,
			status: true,
			cadenceStartedAt: true,
			cadenceKey: true,
			cadenceDays: true,
			cadenceStep: true,
			playbookChecks: true,
		},
	});
	if (!lead) throw notFound("Lead");
	const scriptStage = scriptStageFor(lead.stage);
	const objectionStage = lead.stage === "NEW" ? "QUALIFICATION" : lead.stage;

	const [situation, vars, cadences, script, objections, tasks, used] = await Promise.all([
		loadSituation(prisma, leadId, now),
		leadTemplateVars(prisma, leadId, user.name),
		prisma.playbookCadence.findMany({
			where: { active: true },
			orderBy: { position: "asc" },
			select: { key: true, name: true, description: true, anchor: true },
		}),
		scriptStage ? prisma.playbookScript.findUnique({ where: { stage: scriptStage } }) : null,
		prisma.playbookObjection.findMany({
			where: { active: true, OR: [{ stage: objectionStage }, { stage: null }] },
			orderBy: [{ position: "asc" }, { id: "asc" }],
			select: { id: true, stage: true, title: true, customerSays: true, response: true, feature: true },
		}),
		lead.cadenceStartedAt
			? prisma.activity.findMany({
					where: { leadId, cadenceDay: { not: null } },
					orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
					select: {
						id: true,
						title: true,
						body: true,
						dueAt: true,
						completedAt: true,
						cadenceDay: true,
						metadata: true,
					},
				})
			: [],
		prisma.leadObjection.groupBy({ by: ["objectionId"], where: { leadId }, _count: { _all: true } }),
	]);

	let cadence = null;
	if (lead.cadenceStartedAt) {
		const template = lead.cadenceKey ? cadences.find((c) => c.key === lead.cadenceKey) : null;
		const endOfToday = new Date(now);
		endOfToday.setHours(23, 59, 59, 999);
		const touch = (task: (typeof tasks)[number]) => {
			const meta = (task.metadata ?? {}) as CadenceMeta;
			return {
				activityId: task.id,
				title: task.title,
				channel: meta.channel ?? "WHATSAPP",
				// Montada agora, com os dados atuais do lead (o vendedor ainda pode editar antes de enviar)
				message: meta.template ? fillTemplate(meta.template, vars) : (task.body ?? ""),
				dueAt: task.dueAt,
				overdue: task.dueAt !== null && task.dueAt < now,
			};
		};
		const pending = tasks.filter((t) => !t.completedAt);
		const doneTasks = tasks.filter((t) => t.completedAt);
		const current = pending[0];
		const total = lead.cadenceDays.length > 0 ? lead.cadenceDays.length : tasks.length;
		const progress = cadenceProgress({
			startedAt: lead.cadenceStartedAt,
			done: pending.length === 0 ? total : lead.cadenceStep,
			total,
			lastDoneAt: doneTasks.reduce<Date | null>(
				(latest, t) => (t.completedAt && (!latest || t.completedAt > latest) ? t.completedAt : latest),
				null,
			),
			now,
		});
		const key = lead.cadenceKey ?? CADENCE_KEYS.RETOMADA;
		// A situação mudou (marcou reunião, faltou, foi reaberto): sugere trocar para a cadência certa
		const switchTo =
			SITUATION_EVENT_KEYS.has(situation.suggestion.key) && situation.suggestion.key !== key
				? {
						key: situation.suggestion.key,
						name: cadences.find((c) => c.key === situation.suggestion.key)?.name ?? situation.suggestion.key,
						reason: situation.suggestion.reason,
					}
				: null;
		cadence = {
			key,
			name: template?.name ?? "Retomada D0/D2/D5/D10",
			anchor: template?.anchor ?? "start",
			startedAt: lead.cadenceStartedAt,
			finished: progress?.finished ?? false,
			doneCount: progress?.done ?? 0,
			totalCount: total,
			// Hoje: o toque pendente que vence até o fim do dia; depois disso, o próximo
			today: current?.dueAt && current.dueAt <= endOfToday ? touch(current) : null,
			next: current?.dueAt && current.dueAt > endOfToday ? touch(current) : null,
			switchTo,
		};
	}

	const counts = new Map(used.map((u) => [u.objectionId, u._count._all]));
	return {
		stage: lead.stage,
		suggestion: situation.suggestion,
		hasUpcomingMeeting: situation.nextMeetingAt !== null,
		vars,
		cadences,
		cadence,
		script: script
			? {
					id: script.id,
					stage: script.stage,
					title: script.title,
					items: parseItems(script.items),
					checked: lead.playbookChecks,
				}
			: null,
		objections: objections.map((o) => ({ ...o, usedOnLead: counts.get(o.id) ?? 0 })),
	};
}

/**
 * Notas de passagem de bastão: uma por lead, com qualificação, notas recentes,
 * objeções e o resumo da última reunião transcrita.
 */
export async function createHandoffNotes(
	db: Db,
	leads: { id: number; fromName: string | null }[],
	toName: string,
	authorId: string,
) {
	for (const { id, fromName } of leads) {
		const lead = await db.lead.findUnique({
			where: { id },
			select: {
				name: true,
				companyName: true,
				stage: true,
				channel: true,
				source: true,
				businessType: true,
				managementRole: true,
				contractsRange: true,
				currentTool: true,
				startTimeline: true,
				howArrived: true,
				howArrivedDetail: true,
				plan: true,
				estimatedValue: true,
				requestedFeatures: true,
				kind: true,
				activities: {
					where: { type: "NOTE", body: { not: null } },
					orderBy: { createdAt: "desc" },
					take: 5,
					select: { body: true, createdAt: true },
				},
				objections: { orderBy: { createdAt: "asc" }, select: { title: true } },
			},
		});
		if (!lead || lead.kind !== "PROSPECT") continue;
		const meeting = await db.activity.findFirst({
			where: { leadId: id, type: "MEETING", aiSummary: { not: null } },
			orderBy: { dueAt: "desc" },
			select: { aiSummary: true },
		});
		const body = buildHandoffSummary({
			fromName,
			toName,
			lead: { ...lead, estimatedValue: lead.estimatedValue === null ? null : Number(lead.estimatedValue) },
			notes: lead.activities
				.filter((n): n is { body: string; createdAt: Date } => Boolean(n.body))
				.filter((n) => !n.body.startsWith("Passagem de bastão"))
				.reverse(),
			meetingSummary: meeting?.aiSummary ?? null,
			objections: lead.objections.map((o) => o.title),
		});
		await db.activity.create({
			data: { leadId: id, type: "NOTE", title: "Passagem de bastão", body, authorId },
		});
	}
}
