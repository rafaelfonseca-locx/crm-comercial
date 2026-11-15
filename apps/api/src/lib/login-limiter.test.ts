import { describe, expect, it } from "vitest";
import { LOGIN_WINDOW_MS, MAX_FAILURES_PER_EMAIL, MAX_FAILURES_PER_IP, createLoginLimiter } from "./login-limiter.js";

function setup() {
	let time = 1_000_000;
	const limiter = createLoginLimiter(() => time);
	return {
		limiter,
		advance: (ms: number) => {
			time += ms;
		},
	};
}

describe("loginLimiter", () => {
	it("bloqueia o e-mail depois de 5 falhas e libera após a janela", () => {
		const { limiter, advance } = setup();
		for (let i = 0; i < MAX_FAILURES_PER_EMAIL; i++) {
			expect(limiter.retryAfter("1.1.1.1", "a@x.com")).toBe(0);
			limiter.fail("1.1.1.1", "a@x.com");
		}
		expect(limiter.retryAfter("1.1.1.1", "a@x.com")).toBe(LOGIN_WINDOW_MS / 1000);
		// Outro e-mail do mesmo IP continua liberado
		expect(limiter.retryAfter("1.1.1.1", "b@x.com")).toBe(0);
		advance(LOGIN_WINDOW_MS);
		expect(limiter.retryAfter("1.1.1.1", "a@x.com")).toBe(0);
	});

	it("bloqueia o IP que tenta muitos e-mails", () => {
		const { limiter } = setup();
		for (let i = 0; i < MAX_FAILURES_PER_IP; i++) limiter.fail("2.2.2.2", `u${i}@x.com`);
		expect(limiter.retryAfter("2.2.2.2", "novo@x.com")).toBeGreaterThan(0);
		expect(limiter.retryAfter("3.3.3.3", "novo@x.com")).toBe(0);
	});

	it("login certo zera as falhas do e-mail", () => {
		const { limiter } = setup();
		for (let i = 0; i < MAX_FAILURES_PER_EMAIL - 1; i++) limiter.fail("1.1.1.1", "a@x.com");
		limiter.succeed("a@x.com");
		limiter.fail("1.1.1.1", "a@x.com");
		expect(limiter.retryAfter("1.1.1.1", "a@x.com")).toBe(0);
	});
});
