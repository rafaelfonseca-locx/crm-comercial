import { LoadingContent } from "@/components/feedback/LoadingContent";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ExportMenu } from "@/features/dashboard/export/ExportMenu";
import { downloadXlsx } from "@/features/dashboard/export/export";
import type { SavedView, ViewChart as ViewChartType, ViewConfig, ViewResult } from "@/store/api/@types/views.types";
import { useLazyRunViewQuery, useRunViewQuery } from "@/store/api/endpoints/views.endpoints";
import { formatCurrency } from "@/utils/formatters";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { Pencil, X } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { ChartTypePicker } from "./ChartTypePicker";
import { ChartView } from "./ChartView";
import {
	GROUP_LABELS,
	MEASURE_LABELS,
	SUBJECT_LABELS,
	chartHint,
	drillToTable,
	formatAxis,
	formatMeasure,
	isAdditive,
	viewToTable,
} from "./measures";

type Drill = { key: string; series?: string };

export function DrillDialog({ config, drill, onClose }: { config: ViewConfig; drill: Drill; onClose: () => void }) {
	const { data, isLoading } = useRunViewQuery({ config, drillKey: drill.key, drillSeries: drill.series });
	const rows = data?.data.drill ?? [];
	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose} subtitle={`${rows.length} registro(s)`}>
				Detalhe
			</DialogTitle>
			<DialogContent>
				{isLoading ? (
					<LoadingContent />
				) : (
					<div className="divide-y divide-gray-500/15">
						{rows.map((r) => (
							<div key={`${r.id}`} className="py-1.5 text-sm flex justify-between gap-2">
								<Link to={r.link} className="hover:underline truncate">
									{r.label}
								</Link>
								{r.amount !== null && <span className="opacity-70">{formatCurrency(r.amount)}</span>}
							</div>
						))}
					</div>
				)}
			</DialogContent>
		</Dialog>
	);
}

/** Descrição curta da visão: "Leads · Valor por Etapa e Responsável". */
export function describeView(config: ViewConfig) {
	const by = config.groupBy !== "none" ? ` por ${GROUP_LABELS[config.groupBy]}` : "";
	const and = config.breakdownBy && config.breakdownBy !== "none" ? ` e ${GROUP_LABELS[config.breakdownBy]}` : "";
	const period = config.period.lastDays ? ` · últimos ${config.period.lastDays} dias` : "";
	return `${SUBJECT_LABELS[config.subject]} · ${MEASURE_LABELS[config.measure]}${by}${and}${period}`;
}

/** Gráfico de uma visão (config + resultado), com o aviso quando o tipo não combina com a medida. */
export function ViewChart({
	config,
	result,
	onDrill,
	height,
}: {
	config: ViewConfig;
	result: ViewResult;
	onDrill: (drill: Drill) => void;
	height?: number;
}) {
	const additive = isAdditive(config.measure);
	const hint = chartHint(config.chart, config);
	let chart: ViewChartType = config.chart;
	if ((chart === "pie" || chart === "donut") && !additive) chart = "bars";
	if (config.groupBy === "none" && chart !== "table") chart = "number";
	const usesSeries = !["pie", "donut", "funnel", "number"].includes(chart);
	return (
		<div className="flex flex-col gap-2">
			{hint && chart !== "number" && (
				<Typography variant="caption" color="text.secondary">
					{hint}
				</Typography>
			)}
			<ChartView
				groups={result.groups}
				series={usesSeries ? result.series : []}
				chart={chart}
				additive={additive}
				total={result.total}
				format={(v) => formatMeasure(v, config.measure)}
				formatAxis={(v) => formatAxis(v, config.measure)}
				groupBy={config.groupBy}
				breakdownBy={config.breakdownBy}
				groupLabel={GROUP_LABELS[config.groupBy]}
				valueLabel={MEASURE_LABELS[config.measure]}
				height={height}
				onDrill={(key, series) => onDrill({ key, series })}
			/>
		</div>
	);
}

/** Hook de exportação dos registros de uma visão (até 5.000 linhas). */
export function useExportRecords(config: ViewConfig, title: string) {
	const [run] = useLazyRunViewQuery();
	return async () => {
		const res = await run({ config, drillKey: "all", drillLimit: 5000 }).unwrap();
		downloadXlsx(drillToTable(title, config, res.data.drill ?? []));
	};
}

/** Cartão de uma visão salva no painel "Meus gráficos": troca o tipo de gráfico, exporta e abre o detalhe. */
export function SavedViewCard({
	view,
	chart,
	onChartChange,
	onRemove,
}: {
	view: SavedView;
	chart?: ViewChartType;
	onChartChange: (chart: ViewChartType) => void;
	onRemove: () => void;
}) {
	const config: ViewConfig = { breakdownBy: "none", ...view.config, chart: chart ?? view.config.chart };
	const { data, isFetching } = useRunViewQuery({ config: { ...config, chart: "table" } }); // o tipo de gráfico não muda os dados
	const [drill, setDrill] = useState<Drill | null>(null);
	const chartRef = useRef<HTMLDivElement>(null);
	const result = data?.data;
	const exportRecords = useExportRecords(config, view.name);
	return (
		<Paper variant="outlined" className="p-4 flex flex-col gap-3 min-w-0">
			{drill && <DrillDialog config={config} drill={drill} onClose={() => setDrill(null)} />}
			<div className="flex items-start justify-between gap-2">
				<div className="min-w-0">
					<Typography variant="subtitle2" className="font-bold truncate">
						{view.name}
					</Typography>
					<Typography variant="caption" color="text.secondary" className="block truncate">
						{describeView(config)}
					</Typography>
				</div>
				<div className="flex items-center shrink-0">
					{result && (
						<ExportMenu
							chartRef={chartRef}
							subtitle={describeView(config)}
							getTable={() => viewToTable(view.name, config, result)}
							extra={[{ label: "Registros (Excel)", onClick: exportRecords }]}
						/>
					)}
					<Tooltip title="Editar em Visões">
						<IconButton size="small" component={Link} to={`/visoes?id=${view.id}`} aria-label="Editar visão">
							<Pencil size={16} />
						</IconButton>
					</Tooltip>
					<Tooltip title="Tirar do painel">
						<IconButton size="small" onClick={onRemove} aria-label="Tirar do painel">
							<X size={16} />
						</IconButton>
					</Tooltip>
				</div>
			</div>
			<ChartTypePicker value={config.chart} onChange={onChartChange} />
			<div ref={chartRef} className="min-w-0">
				{!result ? (
					isFetching ? (
						<LoadingContent />
					) : null
				) : result.count === 0 ? (
					<EmptyState compact title="Nada com esses filtros" />
				) : (
					<ViewChart config={config} result={result} onDrill={setDrill} height={280} />
				)}
			</div>
		</Paper>
	);
}
