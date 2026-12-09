import { localMonthKey, localMonthRange, localYearRange, zonedParts } from "../../lib/time.js";

const DAY = 24 * 60 * 60 * 1000;

/**
 * Período escolhido no painel:
 * - "30", "90"...: últimos N dias;
 * - "month" (este mês), "last-month", "month:AAAA-MM";
 * - "quarter" (este trimestre), "year" (este ano), "year:AAAA".
 * Período que inclui hoje termina agora.
 */
export function resolvePeriod(raw: unknown, now: Date, tz: string) {
	const value = String(raw ?? "90");
	const today = zonedParts(now, tz);
	const cap = (end: Date) => (end > now ? now : end);
	const build = (start: Date, end: Date, key: string) => ({
		key,
		start,
		end: cap(end),
		days: Math.max(1, Math.round((cap(end).getTime() - start.getTime()) / DAY)),
	});
	const monthKeyMatch = /^month:(\d{4})-(\d{2})$/.exec(value);
	if (value === "month" || value === "last-month" || monthKeyMatch) {
		let [y, m] = monthKeyMatch ? [Number(monthKeyMatch[1]), Number(monthKeyMatch[2])] : [today.year, today.month];
		if (value === "last-month") [y, m] = m === 1 ? [y - 1, 12] : [y, m - 1];
		const r = localMonthRange(y, m, tz);
		return build(r.start, r.end, `month:${y}-${String(m).padStart(2, "0")}`);
	}
	if (value === "quarter") {
		const first = Math.floor((today.month - 1) / 3) * 3 + 1;
		const start = localMonthRange(today.year, first, tz).start;
		const end = localMonthRange(today.year, first + 2, tz).end;
		return build(start, end, "quarter");
	}
	const yearMatch = /^year(?::(\d{4}))?$/.exec(value);
	if (yearMatch) {
		const y = yearMatch[1] ? Number(yearMatch[1]) : today.year;
		const r = localYearRange(y, tz);
		return build(r.start, r.end, `year:${y}`);
	}
	const days = Math.min(Math.max(Number(value) || 90, 7), 730);
	return { key: String(days), start: new Date(now.getTime() - days * DAY), end: now, days };
}

/** Mês "AAAA-MM" pedido na consulta, ou o mês atual. */
export function requestedMonth(raw: unknown, now: Date, tz: string) {
	const value = String(raw ?? "");
	return /^\d{4}-\d{2}$/.test(value) ? value : localMonthKey(now, tz);
}
