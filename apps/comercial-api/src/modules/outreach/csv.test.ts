import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "./csv.js";

describe("CSV da fila", () => {
	it("escreve e lê de volta com vírgulas, aspas e quebras de linha", () => {
		const csv = toCsv(["id_crm", "mensagem"], [{ id_crm: 1, mensagem: 'Oi, "Ana"\nTudo bem?' }]);
		expect(parseCsv(csv)).toEqual([{ id_crm: "1", mensagem: 'Oi, "Ana"\nTudo bem?' }]);
	});

	it("aceita ponto e vírgula (Excel em português) e ignora linhas vazias", () => {
		expect(parseCsv("ID_CRM;resultado\r\n7;sim\r\n\r\n")).toEqual([{ id_crm: "7", resultado: "sim" }]);
	});
});
