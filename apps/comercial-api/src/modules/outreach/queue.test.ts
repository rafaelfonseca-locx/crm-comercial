import { describe, expect, it } from "vitest";
import { assignSenders, parseQueueDate, phoneStateFromRow, summarizeSenders } from "./queue.js";

describe("fila do OpenBot", () => {
	it("divide os contatos novos para o número com menos contatos", () => {
		const result = assignSenders([1, 2, 3, 4], ["A", "B", "C"], { A: 2, B: 0, C: 1 });
		expect([...result.values()]).toEqual(["B", "B", "C", "A"]);
	});

	it("sem números configurados, não atribui", () => {
		expect(assignSenders([1], [], {}).size).toBe(0);
	});

	it("lê a situação dos telefones e o telefone da vez", () => {
		expect(
			phoneStateFromRow({ telefone_da_vez: "2", situacao_tel_1: "Pessoa errada", situacao_tel_2: "entregue" }),
		).toEqual({ current: 2, phones: ["pessoa_errada", "entregue", null] });
		expect(phoneStateFromRow({ situacao_tel_1: "qualquer" })).toBeNull();
	});

	it("lê datas no formato brasileiro e ISO", () => {
		expect(parseQueueDate("07/12/2026 09:30")?.getHours()).toBe(9);
		expect(parseQueueDate("2026-12-07T12:00:00Z")?.toISOString()).toBe("2026-12-07T12:00:00.000Z");
		expect(parseQueueDate("ontem")).toBeNull();
	});

	it("resume por número", () => {
		const today = new Date(2026, 11, 7, 15);
		const rows = [
			{ sender: "A", sentAt: new Date(2026, 11, 7, 9), consent: "OPTED_IN", lastOutcome: "CALL_BACK" },
			{ sender: "A", sentAt: new Date(2026, 11, 6, 9), consent: "PENDING", lastOutcome: "NO_ANSWER" },
			{ sender: "B", sentAt: null, consent: "PENDING", lastOutcome: null },
		];
		const [a, b, c] = summarizeSenders(rows, ["A", "B", "C"], today);
		expect(a).toMatchObject({ contacts: 2, sent: 2, sentToday: 1, optedIn: 1, replied: 1 });
		expect(b).toMatchObject({ contacts: 1, sent: 0 });
		expect(c.contacts).toBe(0);
	});
});
