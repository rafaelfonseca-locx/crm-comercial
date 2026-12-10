/**
 * SLA de resposta ao lead e tempo até a primeira reunião.
 * - Resposta: horas da chegada do negócio até o primeiro contato registrado (ligação, e-mail, WhatsApp, reunião ou FUP feitos).
 * - Primeira reunião: dias da chegada até a data da primeira reunião marcada.
 * Quem ainda não foi respondido e já passou do prazo entra na lista de estourados.
 */
export type SlaDeal = {
	id: number;
	createdAt: Date;
	firstContactAt: Date | null;
	firstMeetingAt: Date | null;
	owner: string;
	channel: string;
	service: string;
	status: string;
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const round = (n: number) => Math.round(n * 10) / 10;

function median(values: number[]) {
	if (!values.length) return null;
	const sorted = [...values].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return round(sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2);
}

function summarize(deals: SlaDeal[], targetHours: number, targetDays: number, now: Date) {
	const responseHours = deals
		.filter((d) => d.firstContactAt)
		.map((d) => Math.max(0, ((d.firstContactAt as Date).getTime() - d.createdAt.getTime()) / HOUR));
	const meetingDays = deals
		.filter((d) => d.firstMeetingAt)
		.map((d) => Math.max(0, ((d.firstMeetingAt as Date).getTime() - d.createdAt.getTime()) / DAY));
	// Dentro do SLA: respondido no prazo. Fora: respondido depois ou ainda sem resposta com o prazo vencido.
	const due = deals.filter((d) => d.firstContactAt || now.getTime() - d.createdAt.getTime() > targetHours * HOUR);
	const within = due.filter(
		(d) => d.firstContactAt && (d.firstContactAt as Date).getTime() - d.createdAt.getTime() <= targetHours * HOUR,
	);
	const meetingDue = deals.filter((d) => d.firstMeetingAt || now.getTime() - d.createdAt.getTime() > targetDays * DAY);
	const meetingWithin = meetingDue.filter(
		(d) => d.firstMeetingAt && (d.firstMeetingAt as Date).getTime() - d.createdAt.getTime() <= targetDays * DAY,
	);
	return {
		leads: deals.length,
		responded: responseHours.length,
		medianResponseHours: median(responseHours),
		withinSla: due.length ? within.length / due.length : null,
		withMeeting: meetingDays.length,
		medianDaysToMeeting: median(meetingDays),
		meetingWithinTarget: meetingDue.length ? meetingWithin.length / meetingDue.length : null,
		/** % dos leads que chegaram a ter reunião */
		meetingRate: deals.length ? meetingDays.length / deals.length : null,
	};
}

export function slaInsights(deals: SlaDeal[], targetHours: number, targetDays: number, now = new Date()) {
	const group = (key: (d: SlaDeal) => string) =>
		[...new Set(deals.map(key))]
			.map((name) => ({
				name,
				...summarize(
					deals.filter((d) => key(d) === name),
					targetHours,
					targetDays,
					now,
				),
			}))
			.sort((a, b) => b.leads - a.leads);
	return {
		targetHours,
		targetDays,
		total: summarize(deals, targetHours, targetDays, now),
		byOwner: group((d) => d.owner),
		byChannel: group((d) => d.channel),
		byService: group((d) => d.service),
		/** Em andamento, sem nenhum contato e com o prazo de resposta vencido */
		breached: deals
			.filter(
				(d) => !d.firstContactAt && d.status === "OPEN" && now.getTime() - d.createdAt.getTime() > targetHours * HOUR,
			)
			.map((d) => ({ id: d.id, hoursWaiting: Math.round((now.getTime() - d.createdAt.getTime()) / HOUR) }))
			.sort((a, b) => b.hoursWaiting - a.hoursWaiting),
	};
}
