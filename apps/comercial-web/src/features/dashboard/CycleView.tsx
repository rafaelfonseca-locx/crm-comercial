import { LoadingContent } from "@/components/feedback/LoadingContent";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChartTypePicker } from "@/features/charts/ChartTypePicker";
import { ChartView } from "@/features/charts/ChartView";
import { STAGE_META, STAGE_ORDER } from "@/features/deals/constants";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useGetCycleDashboardQuery } from "@/store/api/endpoints";
import type { CycleGroup, CycleStats, ViewChart } from "@/store/api/types";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { AlertTriangle, Timer } from "lucide-react";
import type { ReactNode } from "react";

const days = (v: number | null | undefined) => (v === null || v === undefined ? "-" : `${Math.round(v)} d`);
const stageSeries = STAGE_ORDER.map((s) => ({ key: s, label: STAGE_META[s].label }));

function Box({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
	return (
		<Paper variant="outlined" className="p-4 flex flex-col gap-3 min-w-0">
			<div className="flex items-center justify-between gap-2 flex-wrap">
				<Typography variant="subtitle2" className="font-bold">
					{title}
				</Typography>
				{action}
			</div>
			{children}
		</Paper>
	);
}

function Kpi({ label, stats, hint }: { label: string; stats: CycleStats; hint?: ReactNode }) {
	return (
		<Paper variant="outlined" className="p-4">
			<Typography variant="caption" color="text.secondary" className="uppercase tracking-wide">
				{label}
			</Typography>
			<Typography variant="h5" className="font-bold">
				{stats.avg === null ? "-" : `${Math.round(stats.avg)} dias`}
			</Typography>
			<Typography variant="caption" color="text.secondary" component="div">
				{stats.samples ? `Mediana ${days(stats.median)} · ${stats.samples} negócio(s)` : "Sem negócios encerrados"}
				{hint && <div>{hint}</div>}
			</Typography>
		</Paper>
	);
}

/** Mapa de calor: linhas (serviço ou executivo) x etapas, com a média de dias na etapa. */
function StageHeatmap({ rows, label }: { rows: CycleGroup[]; label: string }) {
	if (!rows.length) return <EmptyState compact title="Sem dados no período" />;
	return (
		<ChartView
			groups={rows.map((r) => ({
				key: r.name,
				label: r.name,
				value: r.won.avg ?? 0,
				count: r.won.samples,
				series: Object.fromEntries(
					STAGE_ORDER.filter((s) => r.byStage[s].avg !== null).map((s) => [
						s,
						{ value: r.byStage[s].avg as number, count: r.byStage[s].samples },
					]),
				),
			}))}
			series={stageSeries}
			chart="heatmap"
			additive={false}
			format={days}
			groupLabel={label}
		/>
	);
}

/** Ciclo total até o ganho, comparando serviços ou executivos (barras). */
function CycleBars({ rows, label }: { rows: CycleGroup[]; label: string }) {
	const [chart, setChart] = usePersistentState<ViewChart>(`comercial.cycle.${label}`, "hbars");
	const data = rows.filter((r) => r.won.avg !== null).sort((a, b) => (b.won.avg ?? 0) - (a.won.avg ?? 0));
	return (
		<div className="flex flex-col gap-2">
			<div className="flex justify-end">
				<ChartTypePicker value={chart} onChange={setChart} options={["hbars", "bars", "table"]} />
			</div>
			{data.length ? (
				<ChartView
					groups={data.map((r) => ({ key: r.name, label: r.name, value: r.won.avg as number, count: r.won.samples }))}
					chart={chart}
					additive={false}
					format={days}
					groupLabel={label}
					valueLabel="Dias até o ganho (média)"
					height={Math.max(200, data.length * 34)}
				/>
			) : (
				<EmptyState compact title="Nenhum ganho no período" />
			)}
		</div>
	);
}

/**
 * Lead time do ciclo de venda: quanto tempo leva para ganhar (e para perder), quanto tempo o negócio fica em
 * cada etapa e como isso muda por serviço e por executivo.
 */
export function CycleView({ ownerId }: { ownerId?: string }) {
	const [period, setPeriod] = usePersistentState("comercial.cycle.days", 365);
	const { data, isLoading } = useGetCycleDashboardQuery({ days: period, ownerId });
	const d = data?.data;
	if (isLoading || !d) return <LoadingContent />;
	const o = d.overall;
	const slowestService = d.byService
		.filter((s) => s.won.samples >= 2)
		.sort((a, b) => (b.won.avg ?? 0) - (a.won.avg ?? 0))[0];
	const fastestOwner = d.byOwner
		.filter((s) => s.won.samples >= 2)
		.sort((a, b) => (a.won.avg ?? 0) - (b.won.avg ?? 0))[0];

	return (
		<div className="flex flex-col gap-4">
			<div className="flex justify-end">
				<TextField
					select
					size="small"
					label="Período"
					value={period}
					onChange={(e) => setPeriod(Number(e.target.value))}
					className="w-48"
				>
					{[90, 180, 365, 730].map((n) => (
						<MenuItem key={n} value={n}>
							Últimos {n} dias
						</MenuItem>
					))}
				</TextField>
			</div>
			{!o ? (
				<EmptyState title="Nenhum negócio no período" />
			) : (
				<>
					<div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
						<Kpi label="Ciclo até o ganho" stats={o.won} hint="Da criação do negócio ao ganho" />
						<Kpi label="Ciclo até a perda" stats={o.lost} hint="Quanto tempo se investe antes de perder" />
						<Paper variant="outlined" className="p-4">
							<Typography variant="caption" color="text.secondary" className="uppercase tracking-wide">
								Etapa mais lenta
							</Typography>
							<Typography variant="h5" className="font-bold">
								{o.slowestStage ? STAGE_META[o.slowestStage].label : "-"}
							</Typography>
							<Typography variant="caption" color="text.secondary">
								{o.slowestStage ? `Em média ${days(o.byStage[o.slowestStage].avg)} parado nela` : ""}
							</Typography>
						</Paper>
					</div>
					{(slowestService || fastestOwner) && (
						<Paper variant="outlined" className="p-4 flex flex-col gap-1 text-sm">
							{slowestService && (
								<div className="flex items-start gap-2">
									<AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" aria-hidden />
									<span>
										Serviço com venda mais longa: <b>{slowestService.name}</b>, {days(slowestService.won.avg)} até o
										ganho
										{slowestService.slowestStage && (
											<>
												, travando mais em <b>{STAGE_META[slowestService.slowestStage].label}</b> (
												{days(slowestService.byStage[slowestService.slowestStage].avg)})
											</>
										)}
										.
									</span>
								</div>
							)}
							{fastestOwner && (
								<div className="flex items-start gap-2">
									<Timer size={16} className="mt-0.5 shrink-0 text-green-700" aria-hidden />
									<span>
										Ciclo mais curto por executivo: <b>{fastestOwner.name}</b>, {days(fastestOwner.won.avg)} até o
										ganho. Vale entender o que essa pessoa faz diferente.
									</span>
								</div>
							)}
						</Paper>
					)}
					<Box title="Dias em cada etapa (média)">
						<ChartView
							groups={STAGE_ORDER.map((s) => ({
								key: s,
								label: STAGE_META[s].label,
								value: o.byStage[s].avg ?? 0,
								count: o.byStage[s].samples,
							}))}
							chart="bars"
							additive={false}
							format={days}
							groupBy="stage"
							groupLabel="Etapa"
							valueLabel="Dias (média)"
							height={240}
						/>
					</Box>
					<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
						<Box title="Ciclo até o ganho por serviço">
							<CycleBars rows={d.byService} label="Serviço" />
						</Box>
						<Box title="Ciclo até o ganho por executivo">
							<CycleBars rows={d.byOwner} label="Executivo" />
						</Box>
					</div>
					<Box title="Onde cada serviço trava (dias por etapa)">
						<StageHeatmap rows={d.byService} label="Serviço" />
					</Box>
					<Box title="Onde cada executivo trava (dias por etapa)">
						<StageHeatmap rows={d.byOwner} label="Executivo" />
					</Box>
					<Typography variant="caption" color="text.secondary">
						Negócios criados ou encerrados nos últimos {d.days} dias. O tempo na etapa conta da entrada até a saída
						(para a próxima etapa, ganho ou perda); a etapa atual de negócios em andamento ainda não entra na média.
						Quanto mais escuro no mapa, mais dias.
					</Typography>
				</>
			)}
		</div>
	);
}
