import type { ViewChart, ViewConfig, ViewResult } from "@/store/api/types";
import { formatCompactCurrency } from "@/utils/formatters";
import type { ColumnType, ExportTable } from "./export";

export const SUBJECT_LABELS: Record<string, string> = {
	deals: "Negócios",
	meetings: "Reuniões",
	tasks: "Tarefas",
	contracts: "Contratos",
	companies: "Empresas",
};
export const MEASURE_LABELS: Record<string, string> = {
	count: "Quantidade",
	amount: "Valor",
	weighted: "Valor ponderado",
	wonAmount: "Valor ganho",
	avgTicket: "Ticket médio",
	avgDays: "Média de dias (criação ao fechamento)",
	cycleDays: "Ciclo de venda (dias até ganhar)",
	stageDays: "Dias parado na etapa atual",
	conversion: "Taxa de ganho",
};
export const GROUP_LABELS: Record<string, string> = {
	none: "Sem agrupar",
	service: "Serviço",
	line: "Linha",
	owner: "Responsável",
	stage: "Etapa",
	status: "Situação",
	temperature: "Temperatura",
	segment: "Segmento",
	source: "Origem",
	month: "Mês",
	quarter: "Trimestre",
	declineReason: "Motivo de declínio",
	customerType: "Novo ou retomada",
	franchisee: "Franqueado",
	contractStage: "Etapa do contrato",
	meetingKind: "Tipo de reunião",
	meetingChannel: "Online ou presencial",
	health: "Saúde do cliente",
	taskState: "Situação da tarefa",
};
export const DATE_LABELS: Record<string, string> = {
	createdAt: "Data de criação",
	wonAt: "Data do ganho",
	closedAt: "Data de fechamento",
	expectedMonth: "Mês previsto",
};

const CURRENCY = ["amount", "weighted", "wonAmount", "avgTicket"];
const DAYS = ["avgDays", "cycleDays", "stageDays"];
/** Medidas que somam: podem empilhar e virar pizza. Médias e taxas não. */
export const isAdditive = (measure: string) => ["count", "amount", "weighted", "wonAmount"].includes(measure);

export function formatMeasure(value: number, measure: string) {
	if (CURRENCY.includes(measure)) return formatCompactCurrency(value);
	if (measure === "conversion") return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
	if (DAYS.includes(measure)) return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} d`;
	return value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

const axisCurrency = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
export function formatAxis(value: number, measure: string) {
	if (CURRENCY.includes(measure)) return `R$ ${axisCurrency.format(value)}`;
	if (measure === "conversion") return `${value}%`;
	if (DAYS.includes(measure)) return `${value} d`;
	return axisCurrency.format(value);
}

export function columnType(measure: string): ColumnType {
	if (CURRENCY.includes(measure)) return "currency";
	if (measure === "conversion") return "percent";
	return "number";
}

/** Valor para planilha: taxa vira fração (o Excel mostra como %). */
const exportValue = (value: number | undefined, measure: string) =>
	value === undefined ? null : measure === "conversion" ? value / 100 : value;

/** Tabela agregada (o que o gráfico mostra) para exportar. */
export function viewToTable(title: string, config: ViewConfig, result: ViewResult): ExportTable {
	const type = columnType(config.measure);
	const series = result.series ?? [];
	const measure = MEASURE_LABELS[config.measure];
	return {
		title,
		columns: [
			{ key: "group", label: GROUP_LABELS[config.groupBy] ?? "Grupo" },
			{ key: "count", label: "Registros", type: "number" },
			...series.map((s) => ({ key: `s:${s.key}`, label: `${s.label} (${measure})`, type })),
			{ key: "value", label: series.length ? `Total (${measure})` : measure, type },
		],
		rows: result.groups.map((g) => ({
			group: g.label,
			count: g.count,
			value: exportValue(g.value, config.measure),
			...Object.fromEntries(series.map((s) => [`s:${s.key}`, exportValue(g.series?.[s.key]?.value, config.measure)])),
		})),
	};
}

/** Tabela com os registros (negócios, reuniões...) por trás do gráfico. */
export function drillToTable(title: string, config: ViewConfig, drill: NonNullable<ViewResult["drill"]>): ExportTable {
	const origin = typeof window === "undefined" ? "" : window.location.origin;
	return {
		title: `${title} - registros`,
		columns: [
			{ key: "label", label: "Registro" },
			{ key: "group", label: GROUP_LABELS[config.groupBy] ?? "Grupo" },
			...(config.breakdownBy && config.breakdownBy !== "none"
				? [{ key: "series", label: GROUP_LABELS[config.breakdownBy] ?? "Série" }]
				: []),
			{ key: "amount", label: "Valor", type: "currency" as const },
			{ key: "link", label: "Link" },
		],
		rows: drill.map((r) => ({ ...r, link: `${origin}${r.link}` })),
	};
}

/** Tipos de gráfico que fazem sentido para a combinação escolhida. */
export function chartHint(chart: ViewChart, config: ViewConfig) {
	const hasSeries = !!config.breakdownBy && config.breakdownBy !== "none";
	if ((chart === "pie" || chart === "donut") && !isAdditive(config.measure))
		return "Pizza e rosca só para quantidade e valores (médias e taxas não somam). Mostrando colunas.";
	if (chart === "stacked" && !isAdditive(config.measure) && hasSeries)
		return "Médias e taxas não empilham: as séries aparecem lado a lado.";
	if (chart === "heatmap" && !hasSeries)
		return 'Escolha uma segunda dimensão em "Quebrar por" para cruzar no mapa de calor.';
	if (chart === "funnel" && config.groupBy !== "stage") return "O funil fica melhor agrupado por Etapa.";
	if ((chart === "pie" || chart === "donut") && hasSeries)
		return "Pizza mostra só o total de cada grupo (sem a segunda dimensão).";
	return null;
}
