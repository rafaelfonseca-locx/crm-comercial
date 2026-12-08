import { describe, expect, it } from "vitest";
import { parseAddresses, parseGmailMessage } from "./gmail.parse.js";

describe("cabeçalhos do Gmail", () => {
	it("extrai os e-mails", () => {
		expect(parseAddresses('"Ana Souza" <Ana@Holding.com.br>, b@y.com')).toEqual(["ana@holding.com.br", "b@y.com"]);
		expect(parseAddresses(null)).toEqual([]);
	});

	it("define direção e o outro lado da conversa", () => {
		const received = parseGmailMessage(
			{
				id: "1",
				threadId: "t",
				snippet: "Oi, tudo bem? Vamos marcar &amp; conversar",
				internalDate: "1765000000000",
				labelIds: ["INBOX"],
				payload: {
					headers: [
						{ name: "From", value: "Cliente <cliente@empresa.com>" },
						{ name: "To", value: "vendedor@locx.com.br" },
						{ name: "Subject", value: "Proposta" },
					],
				},
			},
			"Vendedor@locx.com.br",
		);
		expect(received).toMatchObject({
			direction: "received",
			counterparts: ["cliente@empresa.com"],
			subject: "Proposta",
		});
		expect(received.snippet).toBe("Oi, tudo bem? Vamos marcar & conversar");

		const sent = parseGmailMessage(
			{
				id: "2",
				threadId: "t",
				labelIds: ["SENT"],
				payload: {
					headers: [
						{ name: "From", value: "vendedor@locx.com.br" },
						{ name: "To", value: "cliente@empresa.com" },
						{ name: "Cc", value: "vendedor@locx.com.br, gestor@locx.com.br" },
					],
				},
			},
			"vendedor@locx.com.br",
		);
		expect(sent.direction).toBe("sent");
		expect(sent.counterparts).toEqual(["cliente@empresa.com", "gestor@locx.com.br"]);
		expect(sent.subject).toBe("(sem assunto)");
	});
});
