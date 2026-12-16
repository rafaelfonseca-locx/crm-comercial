import { Delta, Kpi, Panel } from "@/components/ui/Panel";
import { ChartView } from "@/features/charts/ChartView";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useGetGoalHistoryQuery } from "@/store/api/endpoints";
import type { ViewChart } from "@/store/api/types";
import { formatCompactCurrency, formatCurrency, formatPercent } from "@/utils/formatters";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import MenuItem from "@mui/material/MenuItem";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
type Measure = "amount" | "count";

/**
 * Meta x realizado mês a mês, comparando os anos escolhidos (um ou vários), em R$ ou em quantidade de negócios,
 * com a opção de ver acumulado. Cartões com realizado, meta, % e gap do ano mais recente escolhido (até hoje).
 * Respeita o serviço filtrado na página.
 */
export function GoalVsActual({
	serviceId,
	serviceName,
	forecast,
	hideSummary,
}: {
	serviceId?: number;
	serviceName?: string;
	/** Previsão ponderada por mês ("2026-07"); vira uma série a mais nos meses que ainda não acabaram. */
	forecast?: { month: string; forecast: number }[];
	/** Esconde os 4 indicadores quando a página já mostra os mesmos números no topo. */
	hideSummary?: boolean;
}) {
	const thisYear = new Date().getFullYear();
	const options = [thisYear - 4, thisYear - 3, thisYear - 2, thisYear - 1, thisYear];
	const [years, setYears] = usePersistentState<number[]>("comercial.goals.years", [thisYear - 1, thisYear]);
	const [measure, setMeasure] = usePersistentState<Measure>("comercial.goals.measure", "amount");
	const chart: ViewChart = "bars";
	const [cumulative, setCumulative] = usePersistentState("comercial.goals.cumulative", false);
	const [showGoal, setShowGoal] = usePersistentState("comercial.goals.showGoal", true);
	const selected = years.filter((y) => options.includes(y)).sort();
	const { data } = useGetGoalHistoryQuery({ years: (selected.length ? selected : [thisYear]).join(","), serviceId });
	const rows = data?.data.years ?? [];
	const money = measure === "amount";
	const fmt = (v: number) => (money ? formatCompactCurrency(v) : String(Math.round(v)));
	const won = (m: { won: number; wonCount: number }) => (money ? m.won : m.wonCount);
	const goal = (m: { goal: number; goalCount: number }) => (money ? m.goal : m.goalCount);
	const accumulate = (values: number[]) =>
		cumulative ? values.map((_, i) => values.slice(0, i + 1).reduce((a, b) => a + b, 0)) : values;

	const currentMonth = new Date().getMonth() + 1;
	const forecastOf = (i: number) =>
		forecast?.find((f) => f.month === `${thisYear}-${String(i + 1).padStart(2, "0")}`)?.forecast ?? 0;
	const withForecast = !!forecast?.length && money && !cumulative && selected.includes(thisYear);
	const series = [
		...rows.flatMap((r) => [
			{ key: `won-${r.year}`, label: `Realizado ${r.year}` },
			...(showGoal ? [{ key: `goal-${r.year}`, label: `Meta ${r.year}` }] : []),
		]),
		...(withForecast ? [{ key: "forecast", label: `Previsão ${thisYear}` }] : []),
	];
	const perYear = rows.map((r) => ({
		year: r.year,
		won: accumulate(r.months.map(won)),
		goal: accumulate(r.months.map(goal)),
	}));
	const groups = MONTHS.map((label, i) => ({
		key: String(i + 1),
		label,
		value: 0,
		count: 0,
		series: Object.fromEntries([
			...perYear.flatMap((y) => [
				[`won-${y.year}`, { value: y.won[i], count: 0 }],
				...(showGoal ? [[`goal-${y.year}`, { value: y.goal[i], count: 0 }]] : []),
			]),
			...(withForecast ? [["forecast", { value: i + 1 >= currentMonth ? forecastOf(i) : 0, count: 0 }]] : []),
		]),
	}));

	// Cartões: ano mais recente escolhido, até o mês atual quando for o ano corrente
	const latest = rows[rows.length - 1];
	const upTo = latest?.year === thisYear ? new Date().getMonth() + 1 : 12;
	const done = latest?.months.slice(0, upTo) ?? [];
	const realized = done.reduce((a, m) => a + won(m), 0);
	const target = done.reduce((a, m) => a + goal(m), 0);
	const yearTarget = latest?.months.reduce((a, m) => a + goal(m), 0) ?? 0;
	const gap = target - realized;
	const previous = rows.length > 1 ? rows[rows.length - 2] : null;
	const prevRealized = previous?.months.slice(0, upTo).reduce((a, m) => a + won(m), 0) ?? null;
	const show = (v: number) => (money ? formatCurrency(v) : `${Math.round(v)} negócio(s)`);

	return (
		<Panel
			title={`${withForecast ? "Meta, realizado e previsão" : "Meta x realizado"}${serviceName ? `: ${serviceName}` : ""}`}
			action={
				<div className="flex items-center gap-2 flex-wrap">
					<TextField
						select
						size="small"
						value={measure}
						onChange={(e) => setMeasure(e.target.value as Measure)}
						aria-label="Medida"
						className="w-44"
					>
						<MenuItem value="amount">Em R$</MenuItem>
						<MenuItem value="count">Em nº de negócios</MenuItem>
					</TextField>
				</div>
			}
		>
			<div className="flex items-center gap-2 flex-wrap">
				<Typography variant="caption" color="text.secondary">
					Comparar anos:
				</Typography>
				{options.map((y) => {
					const on = selected.includes(y);
					return (
						<Chip
							key={y}
							label={y}
							size="small"
							color={on ? "primary" : "default"}
							variant={on ? "filled" : "outlined"}
							onClick={() => setYears(on ? selected.filter((v) => v !== y) : [...selected, y])}
						/>
					);
				})}
				<FormControlLabel
					control={<Switch size="small" checked={cumulative} onChange={(e) => setCumulative(e.target.checked)} />}
					label={<Typography variant="body2">Acumulado no ano</Typography>}
					className="ml-2"
				/>
				<FormControlLabel
					control={<Switch size="small" checked={showGoal} onChange={(e) => setShowGoal(e.target.checked)} />}
					label={<Typography variant="body2">Mostrar meta</Typography>}
				/>
			</div>
			{latest && !hideSummary && (
				<div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
					<Kpi
						label={`Realizado ${latest.year}${upTo < 12 ? " até hoje" : ""}`}
						value={show(realized)}
						delta={
							prevRealized !== null && previous ? (
								<Delta
									current={realized}
									previous={prevRealized}
									money={money}
									label={`${previous.year} no mesmo período`}
								/>
							) : undefined
						}
					/>
					<Kpi
						label={`Meta ${latest.year}${upTo < 12 ? " até este mês" : ""}`}
						value={target ? show(target) : "Sem meta"}
						hint={yearTarget ? undefined : "cadastre em Metas"}
						info={yearTarget ? `Meta do ano inteiro: ${show(yearTarget)}` : undefined}
					/>
					<Kpi
						label="Atingido"
						value={target ? formatPercent(realized / target) : "-"}
						tone={target ? (realized >= target ? "success.main" : "warning.main") : undefined}
						progress={target ? { value: realized, goal: target } : undefined}
						info={yearTarget ? `${formatPercent(realized / yearTarget)} da meta do ano inteiro` : undefined}
					/>
					<Kpi
						label={gap > 0 ? "Gap (falta)" : "Acima da meta"}
						value={target ? show(Math.abs(gap)) : "-"}
						tone={target ? (gap > 0 ? "error.main" : "success.main") : undefined}
						info={
							yearTarget && yearTarget > realized
								? `Para a meta do ano inteiro faltam ${show(yearTarget - realized)}`
								: undefined
						}
					/>
				</div>
			)}
			{selected.length === 0 ? (
				<Typography variant="body2" color="text.secondary">
					Escolha ao menos um ano.
				</Typography>
			) : (
				<ChartView
					groups={groups}
					series={series}
					chart={chart}
					additive={false}
					format={fmt}
					groupLabel="Mês"
					height={320}
				/>
			)}
		</Panel>
	);
}
