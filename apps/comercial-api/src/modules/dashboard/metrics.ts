import type { DealStage } from "../../lib/db.js";
import { STAGE_ORDER } from "../deals/stage-rules.js";

const DAY = 24 * 60 * 60 * 1000;

export type StageEvent = { dealId: number; toStage: DealStage; createdAt: Date };

/** Chave do mês "AAAA-MM" (UTC; o mês previsto é guardado no dia 1). */
export const monthKey = (date: Date) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;

/** Valor x chance da etapa, só para negócios em andamento. */
export function weightedAmount(deal: { amount: number; stage: DealStage }, probabilities: Record<DealStage, number>) {
	return (deal.amount * (probabilities[deal.stage] ?? 0)) / 100;
}

/**
 * Conversão entre etapas: dos negócios que chegaram à etapa X, quantos chegaram à seguinte.
 * Pular etapa conta como ter passado pelas anteriores. "WON" fecha o funil.
 */
export function stageConversion(events: StageEvent[], wonDealIds: Set<number>) {
	const reached = new Map<number, number>();
	for (const e of events) {
		const index = STAGE_ORDER.indexOf(e.toStage);
		reached.set(e.dealId, Math.max(reached.get(e.dealId) ?? -1, index));
	}
	const counts = STAGE_ORDER.map((_, i) => [...reached.values()].filter((r) => r >= i).length);
	const won = [...reached.keys()].filter((id) => wonDealIds.has(id)).length;
	return STAGE_ORDER.map((stage, i) => {
		const base = counts[i];
		const next = i + 1 < STAGE_ORDER.length ? counts[i + 1] : won;
		return { stage, reached: base, advanced: next, rate: base ? next / base : null };
	});
}

/** Média de dias em cada etapa, contando só as passagens já concluídas (entrou e saiu). */
export function averageDaysInStage(events: StageEvent[]) {
	const byDeal = new Map<number, StageEvent[]>();
	for (const e of events) byDeal.set(e.dealId, [...(byDeal.get(e.dealId) ?? []), e]);
	const totals = new Map<DealStage, { days: number; count: number }>();
	for (const list of byDeal.values()) {
		const sorted = [...list].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
		for (let i = 0; i < sorted.length - 1; i++) {
			const current = sorted[i];
			const next = sorted.slice(i + 1).find((e) => e.toStage !== current.toStage);
			if (!next) continue;
			// Só a primeira saída da etapa (eventos de situação repetem a mesma etapa)
			if (i > 0 && sorted[i - 1].toStage === current.toStage) continue;
			const t = totals.get(current.toStage) ?? { days: 0, count: 0 };
			t.days += (next.createdAt.getTime() - current.createdAt.getTime()) / DAY;
			t.count++;
			totals.set(current.toStage, t);
		}
	}
	return STAGE_ORDER.map((stage) => {
		const t = totals.get(stage);
		return { stage, days: t ? Math.round((t.days / t.count) * 10) / 10 : null, samples: t?.count ?? 0 };
	});
}

/** Dias sem contato a partir do qual o negócio aparece como "sem contato". */
export const NO_CONTACT_DAYS = 7;
/** Dias parado na mesma etapa a partir do qual o negócio é considerado travado, por etapa. */
export const STALLED_DAYS: Record<DealStage, number> = {
	NEW_LEAD: 3,
	PRE_SERVICE: 7,
	PRESENTATION: 14,
	PROPOSAL: 14,
	CONTRACT: 10,
};

export function daysSince(date: Date | null, now = new Date()) {
	return date ? Math.floor((now.getTime() - date.getTime()) / DAY) : null;
}

export function isStalled(deal: { stage: DealStage; stageChangedAt: Date }, now = new Date()) {
	return (daysSince(deal.stageChangedAt, now) ?? 0) >= STALLED_DAYS[deal.stage];
}

export function isWithoutContact(deal: { lastContactAt: Date | null; createdAt: Date }, now = new Date()) {
	return (daysSince(deal.lastContactAt ?? deal.createdAt, now) ?? 0) >= NO_CONTACT_DAYS;
}

/** Mínimo de negócios encerrados que passaram pela etapa para a taxa histórica valer. */
export const MIN_HISTORY_SAMPLES = 10;

export type ClosedDeal = { status: "WON" | "DECLINED"; stage: DealStage; stages: DealStage[] };

/**
 * Chance real de fechar a partir de cada etapa: dos negócios já encerrados (ganhos ou declinados) que chegaram
 * à etapa, quantos % foram ganhos. Pular etapa conta como ter passado pelas anteriores.
 */
export function historicalWinRates(deals: ClosedDeal[]) {
	const reach = deals.map((d) => ({
		won: d.status === "WON",
		index: Math.max(STAGE_ORDER.indexOf(d.stage), ...d.stages.map((s) => STAGE_ORDER.indexOf(s))),
	}));
	return STAGE_ORDER.map((stage, i) => {
		const list = reach.filter((r) => r.index >= i);
		const won = list.filter((r) => r.won).length;
		return { stage, closed: list.length, won, rate: list.length ? Math.round((won / list.length) * 100) : null };
	});
}

export type MeetingRow = {
	dueAt: Date | null;
	createdAt: Date;
	completedAt: Date | null;
	meetingChannel: "ONLINE" | "IN_PERSON" | null;
	rescheduledCount?: number;
	noShow?: boolean;
};

/**
 * Reuniões do período (data da reunião; registro sem data usa a criação):
 * marcadas, realizadas (marcadas como feitas), no-show (o cliente não apareceu), não realizadas
 * (já passaram sem baixa) e ainda por vir.
 */
export function meetingStats(rows: MeetingRow[], now = new Date()) {
	const held = rows.filter((r) => r.completedAt && !r.noShow);
	const pending = rows.filter((r) => !r.completedAt);
	const when = (r: MeetingRow) => r.dueAt ?? r.createdAt;
	const channel = (list: MeetingRow[], c: MeetingRow["meetingChannel"]) =>
		list.filter((r) => r.meetingChannel === c).length;
	return {
		scheduled: rows.length,
		held: held.length,
		noShow: rows.filter((r) => r.noShow).length,
		notHeld: pending.filter((r) => when(r) < now).length,
		upcoming: pending.filter((r) => when(r) >= now).length,
		online: channel(rows, "ONLINE"),
		inPerson: channel(rows, "IN_PERSON"),
		noChannel: channel(rows, null),
		heldOnline: channel(held, "ONLINE"),
		heldInPerson: channel(held, "IN_PERSON"),
		rescheduled: rows.filter((r) => (r.rescheduledCount ?? 0) > 0).length,
	};
}
