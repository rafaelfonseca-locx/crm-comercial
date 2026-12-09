import type { DealStage } from "../../lib/db.js";
import { STAGE_ORDER } from "../deals/stage-rules.js";

/**
 * Lead time do ciclo de venda: quantos dias o negócio leva da criação ao ganho (ou à perda) e quanto tempo
 * fica em cada etapa, por serviço e por executivo. Mostra onde a venda demora.
 */
export type CycleDeal = {
	status: string;
	createdAt: Date;
	wonAt: Date | null;
	closedAt: Date | null;
	service: string;
	owner: string;
	segment?: string | null;
	events: { toStage: DealStage; createdAt: Date }[];
};

const DAY = 24 * 60 * 60 * 1000;
const round = (n: number) => Math.round(n * 10) / 10;

function stats(values: number[]) {
	if (!values.length) return { avg: null, median: null, samples: 0 };
	const sorted = [...values].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
	return {
		avg: round(values.reduce((a, b) => a + b, 0) / values.length),
		median: round(median),
		samples: values.length,
	};
}

/** Passagens concluídas por etapa (entrou e saiu, inclusive saindo por ganho ou perda). */
export function stagePassages(deal: CycleDeal) {
	const sorted = [...deal.events].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
	// Só a primeira entrada de cada sequência na mesma etapa (eventos de situação repetem a etapa)
	const entries = sorted.filter((e, i) => i === 0 || sorted[i - 1].toStage !== e.toStage);
	const end = deal.status === "WON" ? deal.wonAt : deal.status === "DECLINED" ? deal.closedAt : null;
	const out: { stage: DealStage; days: number }[] = [];
	entries.forEach((e, i) => {
		const exit = entries[i + 1]?.createdAt ?? end;
		if (!exit) return;
		out.push({ stage: e.toStage, days: Math.max(0, (exit.getTime() - e.createdAt.getTime()) / DAY) });
	});
	return out;
}

function group(deals: CycleDeal[], key: (d: CycleDeal) => string) {
	const names = [...new Set(deals.map(key))];
	return names
		.map((name) => {
			const list = deals.filter((d) => key(d) === name);
			const won = list.filter((d) => d.status === "WON" && d.wonAt);
			const lost = list.filter((d) => d.status === "DECLINED" && d.closedAt);
			const passages = list.flatMap(stagePassages);
			const byStage = Object.fromEntries(
				STAGE_ORDER.map((stage) => [stage, stats(passages.filter((p) => p.stage === stage).map((p) => p.days))]),
			) as Record<DealStage, ReturnType<typeof stats>>;
			const slowest = STAGE_ORDER.filter((s) => byStage[s].avg !== null).sort(
				(a, b) => (byStage[b].avg ?? 0) - (byStage[a].avg ?? 0),
			)[0];
			return {
				name,
				won: stats(won.map((d) => ((d.wonAt as Date).getTime() - d.createdAt.getTime()) / DAY)),
				lost: stats(lost.map((d) => ((d.closedAt as Date).getTime() - d.createdAt.getTime()) / DAY)),
				byStage,
				slowestStage: slowest ?? null,
			};
		})
		.filter((g) => g.won.samples || g.lost.samples || Object.values(g.byStage).some((s) => s.samples))
		.sort((a, b) => (b.won.samples || 0) - (a.won.samples || 0));
}

export function cycleInsights(deals: CycleDeal[]) {
	const all = group(deals, () => "Todos")[0] ?? null;
	return {
		overall: all,
		byService: group(deals, (d) => d.service),
		byOwner: group(deals, (d) => d.owner),
		bySegment: group(deals, (d) => d.segment?.trim() || "Sem segmento"),
	};
}
