import type { DealStage, DealStatus, Temperature } from "../../lib/db.js";

/**
 * Regras para trazer a planilha CONTROLE COMERCIAL para o CRM (T16 e T23).
 * Funções puras, testadas; o script prisma/import.ts só lê o arquivo e grava.
 */

export const normalize = (text: unknown) =>
	String(text ?? "")
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.replace(/\s+/g, " ")
		.toLowerCase()
		.trim();

/** Texto de uma célula do Excel (rich text, link, fórmula, data). */
export function cellText(value: unknown): string {
	if (value === null || value === undefined) return "";
	if (value instanceof Date) return value.toISOString();
	if (typeof value === "object") {
		const v = value as Record<string, unknown>;
		if ("richText" in v && Array.isArray(v.richText))
			return v.richText
				.map((r) => (r as { text: string }).text)
				.join("")
				.trim();
		if ("text" in v) return cellText(v.text);
		if ("result" in v) return cellText(v.result);
		if ("hyperlink" in v) return String(v.hyperlink);
		return "";
	}
	return String(value).replace(/ /g, " ").trim();
}

export function cellDate(value: unknown): Date | null {
	if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
	if (value && typeof value === "object" && "result" in value) return cellDate((value as { result: unknown }).result);
	const text = cellText(value);
	const br = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
	if (br) {
		const year = Number(br[3].length === 2 ? `20${br[3]}` : br[3]);
		return new Date(Date.UTC(year, Number(br[2]) - 1, Number(br[1]), 12));
	}
	const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
	if (iso) return new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12));
	return null;
}

/** Número de uma célula: aceita 1.234,56, R$, "1 000 000,00", e ignora textos ("Não há", "Sem valor"). */
export function cellNumber(value: unknown): number | null {
	if (typeof value === "number") return Number.isFinite(value) ? value : null;
	if (value && typeof value === "object" && "result" in value) return cellNumber((value as { result: unknown }).result);
	let text = cellText(value).replace(/R\$/gi, "").replace(/\s/g, "");
	if (!text || /[a-z]/i.test(text)) return null;
	if (text.includes(",")) text = text.replace(/\./g, "").replace(",", ".");
	const n = Number(text);
	return Number.isFinite(n) ? n : null;
}

const MONTHS = [
	"janeiro",
	"fevereiro",
	"marco",
	"abril",
	"maio",
	"junho",
	"julho",
	"agosto",
	"setembro",
	"outubro",
	"novembro",
	"dezembro",
];

/** "SETEMBRO" + ano padrão → 1º dia do mês (data "só data"). Aceita datas também. */
export function parseExpectedMonth(value: unknown, defaultYear: number): Date | null {
	const date = cellDate(value);
	if (date) return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
	const index = MONTHS.indexOf(normalize(cellText(value)));
	return index >= 0 ? new Date(Date.UTC(defaultYear, index, 1)) : null;
}

/** Nome do serviço do catálogo para o "tipo de serviço" escrito na planilha. */
const SERVICE_RULES: [RegExp, string][] = [
	[/reforma tribut/, "Reforma Tributária"],
	[/renova/, "Renovação"],
	[/renegoc|negociacao de obras|negociacao aditivo|formalizacao de novos pontos/, "Renegociação"],
	[/revenue/, "Revenue Assurance"],
	[/torre/, "Auditoria de Torres"],
	[/auditoria de iptu/, "Auditoria de IPTU"],
	[/guias|emissao de iptu|^iptu/, "Guias de IPTU"],
	[/auditoria de vendas/, "Auditoria de Vendas"],
	[/ressarc|contas de consumo|contas de energia/, "Gestão e Ressarcimento"],
	[/recovery/, "Recovery Audit"],
	[/expans/, "Expansão"],
	[/avalia/, "Avaliação Imobiliária"],
	[/broker/, "Broker Opinion"],
	[/laudo/, "Laudo técnico"],
	[/customiza/, "Customização"],
	[/^b\.?i\.?$|business intel/, "BI"],
	[/governanca|gfi/, "GFI"],
	[/secondment/, "Secondment"],
	[/bpo|tabulacao|saneamento/, "BPO"],
	[/venda(s)? de ativos/, "Venda de Ativos"],
	[/cobranca/, "Cobrança Amigável"],
	[/averba/, "Averbação"],
	[/sistema|locx ?re/, "Sistema LocX RE"],
];

/** Serviço padrão de cada aba da planilha, quando o tipo escrito não é reconhecido. */
export const TAB_DEFAULT_SERVICE: Record<string, string> = {
	renegociacao: "Renegociação",
	recovery: "Recovery Audit",
	"laudos e broker": "Avaliação Imobiliária",
	sistema: "Sistema LocX RE",
	expansao: "Expansão",
	"b.i. + customizacao": "BI",
	"gfi - governanca financeira imo": "GFI",
};

export const OTHER_SERVICE = "Outros serviços";

export function mapService(typed: string, tab = ""): string {
	const t = normalize(typed);
	for (const [pattern, name] of SERVICE_RULES) if (t && pattern.test(t)) return name;
	return TAB_DEFAULT_SERVICE[normalize(tab)] ?? OTHER_SERVICE;
}

/** Situação da venda na planilha → etapa e situação do negócio. */
export function mapSaleStatus(status: string): { stage: DealStage; status: DealStatus } {
	const s = normalize(status);
	if (s.startsWith("vendido") || s.startsWith("concluido") || s.startsWith("assinado"))
		return { stage: "CONTRACT", status: "WON" };
	if (s.startsWith("declin") || s.startsWith("perdid") || s.startsWith("encerr"))
		return { stage: "PROPOSAL", status: "DECLINED" };
	if (s.startsWith("stand")) return { stage: "PRESENTATION", status: "STAND_BY" };
	if (s.includes("minuta") || s.includes("contrato")) return { stage: "CONTRACT", status: "OPEN" };
	if (s.includes("negocia") || s.includes("aprovacao") || s.includes("proposta"))
		return { stage: "PROPOSAL", status: "OPEN" };
	return { stage: "PRESENTATION", status: "OPEN" };
}

export function mapFarol(value: string): Temperature | null {
	const s = normalize(value);
	if (s.startsWith("quent")) return "HOT";
	if (s.startsWith("morn")) return "WARM";
	if (s.startsWith("fri")) return "COLD";
	return null;
}

/** Acha o usuário pelo nome escrito na planilha ("MARCOS VINICIUS", "Marcos", "LUIS /MARCOS" → primeiro nome). */
export function matchUser<T extends { name: string }>(typed: string, users: T[]): T | null {
	const first = normalize(typed).split(/[\s/,(]+/)[0];
	if (!first || first.includes("@")) return null;
	const candidates = users.filter((u) => normalize(u.name).split(" ")[0] === first);
	return candidates.length === 1 ? candidates[0] : null;
}

/** Localiza a linha de cabeçalho (a primeira que contém todas as colunas exigidas). */
export function findHeader(rows: string[][], required: string[]) {
	const wanted = required.map(normalize);
	for (let i = 0; i < Math.min(rows.length, 10); i++) {
		const cells = rows[i].map(normalize);
		if (wanted.every((w) => cells.includes(w))) return i;
	}
	return -1;
}

/** Índice da primeira coluna cujo título começa com algum dos prefixos. */
export function columnIndex(header: string[], ...prefixes: string[]) {
	const cells = header.map(normalize);
	for (const prefix of prefixes.map(normalize)) {
		const index = cells.findIndex((c) => c.startsWith(prefix));
		if (index >= 0) return index;
	}
	return -1;
}
