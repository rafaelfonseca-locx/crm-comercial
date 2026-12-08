/**
 * Pausa da cadência quando o vendedor fala direto com o cliente fora dela (ligação, WhatsApp, e-mail,
 * reunião registrados à mão). Evita mandar o toque automático da cadência logo depois de uma conversa.
 * Ideia do ZapFlow OS (https://github.com/matheusmongarde/zapflow): a automação pausa quando o atendente
 * responde e volta com "Devolver para IA".
 */

export const PAUSE_DAYS = 3;
const DAY = 24 * 60 * 60 * 1000;

/** Até quando a cadência fica pausada e para quando vai o toque em aberto (nunca antes do que já estava). */
export function pausePlan(now: Date, touchDueAt: Date | null, pausedUntil: Date | null = null) {
	const until = new Date(Math.max(now.getTime() + PAUSE_DAYS * DAY, pausedUntil?.getTime() ?? 0));
	const dueAt = touchDueAt && touchDueAt.getTime() > until.getTime() ? touchDueAt : until;
	return { until, dueAt };
}

export const isPaused = (pausedUntil: Date | null | undefined, now = new Date()) =>
	!!pausedUntil && pausedUntil.getTime() > now.getTime();
