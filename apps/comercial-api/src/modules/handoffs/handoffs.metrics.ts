/**
 * Indicadores da ponte comercial → operação, a partir dos registros de handoff:
 * escopo vendido x entregue, prazo prometido x realizado (SLA e lead time da operação),
 * success fee estimado x realizado e satisfação pós-entrega.
 */
export type HandoffRow = {
	scopeStatus: "PENDING" | "FULL" | "PARTIAL" | "NOT_DELIVERED";
	promisedAt: Date;
	startedAt: Date | null;
	deliveredAt: Date | null;
	wonAt: Date | null;
	successFeeEstimate: number;
	successFeeActual: number | null;
	marginPlanned: number | null;
	marginActual: number | null;
	satisfaction: number | null;
	amount: number;
};

const DAY = 24 * 60 * 60 * 1000;
const avg = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
const round = (n: number | null, digits = 1) => (n === null ? null : Math.round(n * 10 ** digits) / 10 ** digits);

export function handoffMetrics(rows: HandoffRow[], now = new Date()) {
	const delivered = rows.filter((r) => r.deliveredAt);
	const finished = rows.filter((r) => r.scopeStatus !== "PENDING");
	const onTime = delivered.filter((r) => (r.deliveredAt as Date).getTime() <= r.promisedAt.getTime());
	const late = rows.filter((r) => !r.deliveredAt && r.promisedAt.getTime() < now.getTime());
	const leadTimes = delivered
		.filter((r) => r.wonAt)
		.map((r) => ((r.deliveredAt as Date).getTime() - (r.wonAt as Date).getTime()) / DAY);
	const slipDays = delivered.map((r) => ((r.deliveredAt as Date).getTime() - r.promisedAt.getTime()) / DAY);
	const withFee = rows.filter((r) => r.successFeeEstimate > 0 && r.successFeeActual !== null);
	const feeEstimated = withFee.reduce((a, r) => a + r.successFeeEstimate, 0);
	const feeActual = withFee.reduce((a, r) => a + (r.successFeeActual ?? 0), 0);
	const withMargin = rows.filter((r) => r.marginPlanned !== null && r.marginActual !== null);
	const scores = rows.map((r) => r.satisfaction).filter((s): s is number => s !== null);
	const promoters = scores.filter((s) => s >= 9).length;
	const detractors = scores.filter((s) => s <= 6).length;
	return {
		total: rows.length,
		pending: rows.length - finished.length,
		scope: {
			full: finished.filter((r) => r.scopeStatus === "FULL").length,
			partial: finished.filter((r) => r.scopeStatus === "PARTIAL").length,
			notDelivered: finished.filter((r) => r.scopeStatus === "NOT_DELIVERED").length,
			/** % entregue como vendido, entre os que já terminaram */
			fullRate: finished.length ? finished.filter((r) => r.scopeStatus === "FULL").length / finished.length : null,
		},
		deadline: {
			delivered: delivered.length,
			onTimeRate: delivered.length ? onTime.length / delivered.length : null,
			/** Em entrega e com o prazo prometido já vencido */
			late: late.length,
			avgSlipDays: round(avg(slipDays)),
			avgLeadTimeDays: round(avg(leadTimes)),
		},
		successFee: {
			samples: withFee.length,
			estimated: feeEstimated,
			actual: feeActual,
			/** Realizado ÷ estimado: 1 = previsão certeira; abaixo de 1 = o comercial prometeu mais do que veio */
			accuracy: feeEstimated ? feeActual / feeEstimated : null,
			pendingEstimate: rows.filter((r) => r.successFeeActual === null).reduce((a, r) => a + r.successFeeEstimate, 0),
		},
		margin: {
			samples: withMargin.length,
			planned: round(avg(withMargin.map((r) => r.marginPlanned as number))),
			actual: round(avg(withMargin.map((r) => r.marginActual as number))),
		},
		satisfaction: {
			samples: scores.length,
			average: round(avg(scores)),
			/** NPS: % promotores (9-10) - % detratores (0-6) */
			nps: scores.length ? Math.round(((promoters - detractors) / scores.length) * 100) : null,
		},
	};
}
