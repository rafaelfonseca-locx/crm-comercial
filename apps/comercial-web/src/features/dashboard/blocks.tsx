import { EmptyState } from "@/components/ui/EmptyState";
import { ChartTypePicker } from "@/features/charts/ChartTypePicker";
import { ChartView } from "@/features/charts/ChartView";
import { formatMonth } from "@/features/deals/components";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useGetArrivalsQuery } from "@/store/api/endpoints";
import type { ViewChart } from "@/store/api/types";
import { formatCompactCurrency, formatCurrency, formatPercent } from "@/utils/formatters";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { PeriodPicker, periodLabel } from "./period";

/** Variação contra o ano anterior: "+12% vs. 2025". Sem base, mostra só o valor anterior. */
export function YearDelta({
	current,
	previous,
	money,
	label = "ano anterior",
}: {
	current: number;
	previous: number;
	money?: boolean;
	label?: string;
}) {
	const fmt = (v: number) => (money ? formatCurrency(v) : String(v));
	if (!previous) {
		return (
			<span className="opacity-70">
				{label}: {fmt(0)}
			</span>
		);
	}
	const change = (current - previous) / previous;
	const up = change >= 0;
	return (
		<span title={`${label}: ${fmt(previous)}`}>
			<b className={up ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400"}>
				{up ? "▲" : "▼"} {formatPercent(Math.abs(change))}
			</b>{" "}
			<span className="opacity-70">
				vs. {label} ({fmt(previous)})
			</span>
		</span>
	);
}

/** Rótulo do período: semana "07/12" ou mês "dez/26". */
const bucketLabel = (period: string, group: "week" | "month") =>
	group === "week" ? `${period.slice(8, 10)}/${period.slice(5, 7)}` : formatMonth(period);

/**
 * Chegadas de leads por canal ao longo do tempo. Junta a origem do negócio, os pontos de contato (site, RD,
 * WhatsApp/OpenBot) e as ferramentas do CRM (prospecção, base fria, feiras e parceiros).
 */
export function ArrivalsBlock({ ownerId, serviceId }: { ownerId?: string; serviceId?: number }) {
	const [period, setPeriod] = usePersistentState("comercial.dashboard.arrivalsPeriod", "90");
	const [chart, setChart] = usePersistentState<ViewChart>("comercial.dashboard.arrivalsChart2", "stacked");
	const { data } = useGetArrivalsQuery({ period, ownerId, serviceId });
	const a = data?.data;
	// Até 6 canais com cor própria; o resto vira "Outros" e "Não informado" fica neutro (cores não se repetem)
	const named = (a?.channels ?? []).filter((c) => c.channel !== "Não informado");
	const top = new Set(named.slice(0, named.length > 7 ? 6 : 7).map((c) => c.channel));
	const keyOf = (channel: string) => (top.has(channel) ? channel : channel === "Não informado" ? "none" : "__other");
	const others = named.length - top.size;
	const series = [
		...named.filter((c) => top.has(c.channel)).map((c) => ({ key: c.channel, label: c.channel })),
		...(others > 0 ? [{ key: "__other", label: `Outros (${others})` }] : []),
		...((a?.channels ?? []).some((c) => c.channel === "Não informado")
			? [{ key: "none", label: "Não informado" }]
			: []),
	];
	const groups = (a?.periods ?? []).map((p) => {
		const byKey: Record<string, { value: number; count: number }> = {};
		for (const [channel, v] of Object.entries(p.byChannel)) {
			const k = keyOf(channel);
			byKey[k] = { value: (byKey[k]?.value ?? 0) + v, count: (byKey[k]?.count ?? 0) + v };
		}
		return {
			key: p.period,
			label: bucketLabel(p.period, a?.group ?? "week"),
			value: p.total,
			count: p.total,
			series: byKey,
		};
	});
	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<Typography variant="body2">
					<b>{a?.total ?? 0}</b> lead(s) {periodLabel(period)}
					{a && (
						<>
							{" · "}
							<YearDelta current={a.total} previous={a.previousTotal} label="mesmo período do ano anterior" />
						</>
					)}
				</Typography>
				<div className="flex items-center gap-2">
					<ChartTypePicker value={chart} onChange={setChart} options={["stacked", "bars", "line", "table"]} />
					<PeriodPicker value={period} onChange={setPeriod} className="w-44" />
				</div>
			</div>
			{!a?.total ? (
				<EmptyState compact title="Nenhum lead chegou no período" />
			) : (
				<>
					<ChartView
						groups={groups}
						series={series}
						chart={chart}
						additive
						format={(v) => String(v)}
						formatAxis={(v) => String(v)}
						groupLabel={a.group === "week" ? "Semana" : "Mês"}
						valueLabel="Leads"
						height={280}
					/>
					<div className="overflow-x-auto">
						<Table size="small">
							<TableHead>
								<TableRow>
									<TableCell>Canal</TableCell>
									<TableCell align="right">Leads</TableCell>
									<TableCell align="right">vs. ano anterior</TableCell>
									<TableCell align="right">Viraram venda</TableCell>
									<TableCell align="right">R$ ganho</TableCell>
								</TableRow>
							</TableHead>
							<TableBody>
								{a.channels.map((c) => (
									<TableRow key={c.channel}>
										<TableCell>{c.channel}</TableCell>
										<TableCell align="right" className="font-semibold">
											{c.count}
										</TableCell>
										<TableCell align="right" className="whitespace-nowrap">
											{c.previous ? (
												<span
													className={
														c.count >= c.previous
															? "text-green-700 dark:text-green-400"
															: "text-red-600 dark:text-red-400"
													}
												>
													{c.count >= c.previous ? "▲" : "▼"}{" "}
													{formatPercent(Math.abs(c.count - c.previous) / c.previous)}
												</span>
											) : (
												<span className="opacity-60">novo</span>
											)}
										</TableCell>
										<TableCell align="right" className="whitespace-nowrap">
											{c.won}
											{c.count > 0 && <span className="opacity-60 text-xs"> ({formatPercent(c.won / c.count)})</span>}
										</TableCell>
										<TableCell align="right">{formatCompactCurrency(c.wonAmount)}</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				</>
			)}
		</div>
	);
}
