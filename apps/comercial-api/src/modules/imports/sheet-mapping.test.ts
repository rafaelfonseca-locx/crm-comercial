import { describe, expect, it } from "vitest";
import {
	cellNumber,
	cellText,
	findHeader,
	mapFarol,
	mapSaleStatus,
	mapService,
	matchUser,
	parseExpectedMonth,
} from "./sheet-mapping.js";

describe("importação da planilha comercial", () => {
	it("lê textos e números das células", () => {
		expect(cellText({ richText: [{ text: "MARCELO " }, { text: "POLIZELL" }] })).toBe("MARCELO POLIZELL");
		expect(cellText("SMARTFIT ")).toBe("SMARTFIT");
		expect(cellNumber("1 000 000,00")).toBe(1000000);
		expect(cellNumber("R$ 8.700,50")).toBe(8700.5);
		expect(cellNumber(2500000)).toBe(2500000);
		expect(cellNumber("Não há")).toBeNull();
	});

	it("mês previsto escrito por extenso usa o ano informado", () => {
		expect(parseExpectedMonth("MARÇO", 2026)?.toISOString()).toBe("2026-03-01T00:00:00.000Z");
		expect(parseExpectedMonth("qualquer", 2026)).toBeNull();
	});

	it("reconhece o serviço pelo tipo escrito ou pela aba", () => {
		expect(mapService("Renegociação ")).toBe("Renegociação");
		expect(mapService("SISTEMA LOCX RE")).toBe("Sistema LocX RE");
		expect(mapService("Recovery Audit")).toBe("Recovery Audit");
		expect(mapService("AVALIAÇÃO IMOBILIÁRIA ")).toBe("Avaliação Imobiliária");
		expect(mapService("Governança Financeira Imobiliária")).toBe("GFI");
		expect(mapService("B.I.")).toBe("BI");
		expect(mapService("Negociação aditivo Reforma Tributaria")).toBe("Reforma Tributária");
		expect(mapService("", "RECOVERY")).toBe("Recovery Audit");
		expect(mapService("Troca de fiador e garantia", "OUTROS")).toBe("Outros serviços");
	});

	it("traduz a situação da venda e o farol", () => {
		expect(mapSaleStatus("VENDIDO 2025")).toEqual({ stage: "CONTRACT", status: "WON" });
		expect(mapSaleStatus("DECLINADO")).toEqual({ stage: "PROPOSAL", status: "DECLINED" });
		expect(mapSaleStatus("STAND BY")).toEqual({ stage: "PRESENTATION", status: "STAND_BY" });
		expect(mapSaleStatus("AGUARDANDO APROVAÇÃO")).toEqual({ stage: "PROPOSAL", status: "OPEN" });
		expect(mapSaleStatus("MINUTA")).toEqual({ stage: "CONTRACT", status: "OPEN" });
		expect(mapFarol("QUENTE")).toBe("HOT");
		expect(mapFarol("CONCLUÍDO")).toBeNull();
	});

	it("acha o executivo pelo primeiro nome, só quando não há dúvida", () => {
		const users = [{ name: "Marcos Silva" }, { name: "Matheus Bastos" }, { name: "Ana Lima" }, { name: "Ana Souza" }];
		expect(matchUser("MARCOS VINICIUS SALVADOR SILVA", users)?.name).toBe("Marcos Silva");
		expect(matchUser("LUIS /MARCOS", users)).toBeNull();
		expect(matchUser("Ana", users)).toBeNull();
		expect(matchUser("financeiro@empresa.com", users)).toBeNull();
	});

	it("encontra o cabeçalho abaixo do título da aba", () => {
		const rows = [["ACOMPANHAMENTO COMERCIAL 2026"], [], ["MÊS PREVISTO", "CLIENTE", "STATUS DA VENDA"]];
		expect(findHeader(rows, ["Cliente", "Status da venda"])).toBe(2);
	});
});
