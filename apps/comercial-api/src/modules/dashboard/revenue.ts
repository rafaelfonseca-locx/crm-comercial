import type { DealStage, PricingModel } from "../../lib/db.js";
import type { Pricing } from "../catalog/pricing.js";

/**
 * Receita por tipo, a partir do modelo de cobrança do negócio:
 * - recorrente: mensalidade x meses (entra mês a mês, a partir do fechamento);
 * - por entrega: setup, fee fixo, preço por unidade e o mínimo garantido;
 * - success fee: % sobre o recuperado ou o benefício. É potencial, não receita certa: fica sempre à parte.
 * A soma das três partes é o valor estimado do negócio.
 */
export type RevenueKind = "recurring" | "delivery" | "successFee";
export type RevenueSplit = Record<RevenueKind, number> & { monthly: number; months: number };

const n = (v: number | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** Tipo usado quando o negócio não tem os campos de preço (ex.: importado só com o valor). */
const FALLBACK_KIND: Record<PricingModel, RevenueKind> = {
	SUCCESS_FEE: "successFee",
	TIERED_PERCENT: "successFee",
	MINIMUM_PLUS_FEE: "delivery",
	MONTHLY_PLUS_FEE: "recurring",
	SETUP_MONTHLY_TERM: "recurring",
	MONTHLY_BY_SCENARIO: "recurring",
	UNIT_PRICE: "delivery",
	FIXED_FEE: "delivery",
};

export function revenueSplit(model: PricingModel, pricing: Pricing, amount: number): RevenueSplit {
	const split: RevenueSplit = { recurring: 0, delivery: 0, successFee: 0, monthly: 0, months: 0 };
	const fee = (n(pricing.baseValue) * n(pricing.feePercent)) / 100;
	const months = (fallback: number) => n(pricing.months) || fallback;
	switch (model) {
		case "SUCCESS_FEE":
		case "TIERED_PERCENT":
			split.successFee = fee;
			break;
		case "MINIMUM_PLUS_FEE":
			split.delivery = n(pricing.minimumValue);
			split.successFee = Math.max(0, fee - n(pricing.minimumValue));
			break;
		case "MONTHLY_PLUS_FEE":
			split.months = months(12);
			split.monthly = n(pricing.monthlyValue);
			split.recurring = split.monthly * split.months;
			split.successFee = fee;
			break;
		case "SETUP_MONTHLY_TERM":
			split.months = n(pricing.months);
			split.monthly = n(pricing.monthlyValue);
			split.recurring = split.monthly * split.months;
			split.delivery = n(pricing.setupValue);
			break;
		case "MONTHLY_BY_SCENARIO":
			split.months = months(1);
			split.monthly = n(pricing.monthlyValue);
			split.recurring = split.monthly * split.months;
			break;
		case "UNIT_PRICE":
			split.delivery = n(pricing.unitsQty) * n(pricing.unitPrice);
			break;
		case "FIXED_FEE":
			split.delivery = n(pricing.fixedValue);
			break;
	}
	const total = split.recurring + split.delivery + split.successFee;
	// Sem campos de preço (ou valor ajustado à mão): o valor do negócio vai todo para o tipo do modelo
	if (total <= 0 && amount > 0) {
		const kind = FALLBACK_KIND[model];
		split[kind] = amount;
		if (kind === "recurring") {
			split.months = 12;
			split.monthly = amount / 12;
		}
	}
	return split;
}

export type ForecastDeal = {
	status: string;
	stage: DealStage;
	amount: number;
	/** Mês previsto (em andamento) ou mês do ganho (ganhos), "AAAA-MM" */
	month: string | null;
	split: RevenueSplit;
};

/** Soma meses a uma chave "AAAA-MM". */
export function addMonths(key: string, count: number) {
	const [y, m] = key.split("-").map(Number);
	const date = new Date(Date.UTC(y, m - 1 + count, 1));
	return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Previsão mês a mês (a partir de `start`, `horizon` meses), em três leituras lado a lado:
 * - compromisso: negócios em Contrato (quase certos), sem ponderar;
 * - ponderado: valor x chance da etapa (o número realista);
 * - bruto: tudo o que está previsto para o mês (o teto).
 * A mensalidade entra espalhada pelos meses do contrato a partir do mês previsto; por entrega e success fee
 * entram no mês previsto. Ganhos já fechados somam a recorrente contratada (mensalidades que ainda vão entrar).
 */
export function revenueForecast(
	deals: ForecastDeal[],
	probabilities: Record<DealStage, number>,
	start: string,
	horizon: number,
) {
	const months = Array.from({ length: horizon }, (_, i) => addMonths(start, i));
	const empty = () => ({ recurring: 0, delivery: 0, successFee: 0 });
	const rows = new Map(
		months.map((m) => [m, { month: m, committed: empty(), weighted: empty(), gross: empty(), contracted: 0 }]),
	);
	const spread = (deal: ForecastDeal, apply: (month: string, kind: RevenueKind, value: number) => void) => {
		if (!deal.month) return;
		const { split } = deal;
		if (split.recurring > 0) {
			const count = Math.max(1, split.months);
			const monthly = split.monthly || split.recurring / count;
			for (let i = 0; i < count; i++) apply(addMonths(deal.month, i), "recurring", monthly);
		}
		if (split.delivery > 0) apply(deal.month, "delivery", split.delivery);
		if (split.successFee > 0) apply(deal.month, "successFee", split.successFee);
	};
	for (const deal of deals) {
		if (deal.status === "WON") {
			spread(deal, (month, kind, value) => {
				const row = rows.get(month);
				if (row && kind === "recurring") row.contracted += value;
			});
			continue;
		}
		if (deal.status !== "OPEN") continue;
		const chance = (probabilities[deal.stage] ?? 0) / 100;
		spread(deal, (month, kind, value) => {
			const row = rows.get(month);
			if (!row) return;
			row.gross[kind] += value;
			row.weighted[kind] += value * chance;
			if (deal.stage === "CONTRACT") row.committed[kind] += value;
		});
	}
	return [...rows.values()];
}

/** Soma das leituras nos próximos 3, 6 e 12 meses. */
export function forecastHorizons(rows: ReturnType<typeof revenueForecast>) {
	return [3, 6, 12].map((months) => {
		const list = rows.slice(0, months);
		const total = (pick: (r: (typeof rows)[number]) => { recurring: number; delivery: number; successFee: number }) => {
			const acc = { recurring: 0, delivery: 0, successFee: 0 };
			for (const r of list) {
				const v = pick(r);
				acc.recurring += v.recurring;
				acc.delivery += v.delivery;
				acc.successFee += v.successFee;
			}
			return acc;
		};
		return {
			months,
			committed: total((r) => r.committed),
			weighted: total((r) => r.weighted),
			gross: total((r) => r.gross),
			contracted: list.reduce((a, r) => a + r.contracted, 0),
		};
	});
}
