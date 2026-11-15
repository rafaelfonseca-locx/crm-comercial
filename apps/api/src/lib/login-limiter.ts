/**
 * Limite de tentativas de login (força bruta). Conta só as falhas, em memória (a API roda em instância única).
 * Por e-mail: 5 falhas em 15 min bloqueiam aquele e-mail. Por IP: 20 falhas em 15 min, mais folgado porque
 * vários usuários podem sair pelo mesmo IP (escritório, proxy).
 */
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const MAX_FAILURES_PER_EMAIL = 5;
export const MAX_FAILURES_PER_IP = 20;

type Entry = { count: number; resetAt: number };

export function createLoginLimiter(now: () => number = Date.now) {
	const failures = new Map<string, Entry>();

	const current = (key: string) => {
		const entry = failures.get(key);
		if (entry && entry.resetAt <= now()) {
			failures.delete(key);
			return undefined;
		}
		return entry;
	};

	const keys = (ip: string, email: string) => [
		{ key: `email:${email}`, max: MAX_FAILURES_PER_EMAIL },
		{ key: `ip:${ip}`, max: MAX_FAILURES_PER_IP },
	];

	return {
		/** Segundos até liberar, ou 0 se pode tentar. */
		retryAfter(ip: string, email: string) {
			let wait = 0;
			for (const { key, max } of keys(ip, email)) {
				const entry = current(key);
				if (entry && entry.count >= max) wait = Math.max(wait, Math.ceil((entry.resetAt - now()) / 1000));
			}
			return wait;
		},
		fail(ip: string, email: string) {
			for (const { key } of keys(ip, email)) {
				const entry = current(key);
				if (entry) entry.count++;
				else failures.set(key, { count: 1, resetAt: now() + LOGIN_WINDOW_MS });
			}
			// Evita crescer sem limite com e-mails aleatórios
			if (failures.size > 10_000) {
				for (const [key, entry] of failures) if (entry.resetAt <= now()) failures.delete(key);
			}
		},
		/** Login certo zera as falhas daquele e-mail (as do IP continuam valendo). */
		succeed(email: string) {
			failures.delete(`email:${email}`);
		},
	};
}

export const loginLimiter = createLoginLimiter();
