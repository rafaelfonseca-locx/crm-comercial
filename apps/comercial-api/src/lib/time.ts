/**
 * Datas no fuso do time (America/Sao_Paulo por padrão). O servidor roda em UTC: "hoje" e "este mês"
 * precisam ser calculados no fuso local, senão depois das 21h de Brasília o dia já virou.
 */
export const DEFAULT_TIMEZONE = "America/Sao_Paulo";

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(timeZone: string) {
	let f = formatters.get(timeZone);
	if (!f) {
		f = new Intl.DateTimeFormat("en-US", {
			timeZone,
			hourCycle: "h23",
			year: "numeric",
			month: "2-digit",
			day: "2-digit",
			hour: "2-digit",
			minute: "2-digit",
			second: "2-digit",
			weekday: "short",
		});
		formatters.set(timeZone, f);
	}
	return f;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type ZonedParts = {
	year: number;
	month: number;
	day: number;
	hour: number;
	minute: number;
	second: number;
	/** 0 = domingo */
	weekday: number;
};

export function zonedParts(date: Date, timeZone = DEFAULT_TIMEZONE): ZonedParts {
	const parts = Object.fromEntries(
		formatter(timeZone)
			.formatToParts(date)
			.map((p) => [p.type, p.value]),
	);
	return {
		year: Number(parts.year),
		month: Number(parts.month),
		day: Number(parts.day),
		hour: Number(parts.hour),
		minute: Number(parts.minute),
		second: Number(parts.second),
		weekday: WEEKDAYS.indexOf(parts.weekday),
	};
}

function offsetMs(date: Date, timeZone: string) {
	const p = zonedParts(date, timeZone);
	const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
	return asUtc - (date.getTime() - date.getUTCMilliseconds());
}

/** Instante (UTC) correspondente a uma data e hora no fuso informado. */
export function zonedTime(year: number, month: number, day: number, hour = 0, minute = 0, timeZone = DEFAULT_TIMEZONE) {
	const guess = Date.UTC(year, month - 1, day, hour, minute);
	const first = guess - offsetMs(new Date(guess), timeZone);
	return new Date(guess - offsetMs(new Date(first), timeZone));
}

export function startOfLocalDay(date: Date, timeZone = DEFAULT_TIMEZONE) {
	const p = zonedParts(date, timeZone);
	return zonedTime(p.year, p.month, p.day, 0, 0, timeZone);
}

export function endOfLocalDay(date: Date, timeZone = DEFAULT_TIMEZONE) {
	const p = zonedParts(date, timeZone);
	return new Date(zonedTime(p.year, p.month, p.day + 1, 0, 0, timeZone).getTime() - 1);
}

/** Mês local como data "só data" (dia 1 às 00:00 UTC), o formato usado em Goal.month e Deal.expectedMonth. */
export function localMonthStart(date: Date, timeZone = DEFAULT_TIMEZONE) {
	const p = zonedParts(date, timeZone);
	return new Date(Date.UTC(p.year, p.month - 1, 1));
}

/** Início e fim (instantes) de um mês local. `month` de 1 a 12. */
export function localMonthRange(year: number, month: number, timeZone = DEFAULT_TIMEZONE) {
	return { start: zonedTime(year, month, 1, 0, 0, timeZone), end: zonedTime(year, month + 1, 1, 0, 0, timeZone) };
}

export function localYearRange(year: number, timeZone = DEFAULT_TIMEZONE) {
	return { start: zonedTime(year, 1, 1, 0, 0, timeZone), end: zonedTime(year + 1, 1, 1, 0, 0, timeZone) };
}

/** "AAAA-MM" de um instante, no fuso local. */
export function localMonthKey(date: Date, timeZone = DEFAULT_TIMEZONE) {
	const p = zonedParts(date, timeZone);
	return `${p.year}-${String(p.month).padStart(2, "0")}`;
}

/** Chave da semana (segunda-feira local) para evitar avisos repetidos na mesma semana. */
export function localWeekKey(date: Date, timeZone = DEFAULT_TIMEZONE) {
	const p = zonedParts(date, timeZone);
	const monday = new Date(Date.UTC(p.year, p.month - 1, p.day - ((p.weekday + 6) % 7)));
	return monday.toISOString().slice(0, 10);
}

/**
 * Data de fechamento escolhida pelo vendedor ("AAAA-MM-DD", dia local). Hoje vira o momento atual;
 * dias anteriores viram meio-dia local daquele dia. Data futura não é aceita (retorna null).
 */
export function closingMoment(day: string, now = new Date(), timeZone = DEFAULT_TIMEZONE) {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
	if (!match) return null;
	const [year, month, date] = [Number(match[1]), Number(match[2]), Number(match[3])];
	const today = zonedParts(now, timeZone);
	const key = year * 10000 + month * 100 + date;
	const todayKey = today.year * 10000 + today.month * 100 + today.day;
	if (key > todayKey) return null;
	if (key === todayKey) return now;
	return zonedTime(year, month, date, 12, 0, timeZone);
}
