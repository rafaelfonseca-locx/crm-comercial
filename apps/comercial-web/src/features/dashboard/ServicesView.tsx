import { LoadingContent } from "@/components/feedback/LoadingContent";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChartTypePicker } from "@/features/charts/ChartTypePicker";
import { ChartView } from "@/features/charts/ChartView";
import { formatMonth } from "@/features/deals/components";
import { DECLINE_LABELS } from "@/features/deals/constants";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useGetServicesDashboardQuery } from "@/store/api/endpoints";
import type { ServiceRow, ViewChart } from "@/store/api/types";
import { formatCompactCurrency, formatCurrency, formatPercent } from "@/utils/formatters";
import Alert from "@mui/material/Alert";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { GoalVsActual } from "./GoalVsActual";
import { ProbabilityNotice, YearDelta } from "./blocks";

type Measure = "amount" | "avgTicket" | "winRate" | "avgCycleDays" | "openAmount";
const MEASURES: { value: Measure; label: string }[] = [
	{ value: "amount", label: "Receita ganha (R$)" },
	{ value: "avgTicket", label: "Ticket médio (R$)" },
	{ value: "winRate", label: "Conversão" },
	{ value: "avgCycleDays", label: "Ciclo de venda (dias)" },
	{ value: "openAmount", label: "Pipeline em andamento (R$)" },
];
const formatMeasure = (m: Measure, v: number) =>
	m === "winRate" ? formatPercent(v) : m === "avgCycleDays" ? `${Math.round(v)} d` : formatCompactCurrency(v);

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

function Kpi({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
	return (
		<Paper variant="outlined" className="p-3">
			<Typography variant="caption" color="text.secondary" className="uppercase tracking-wide">
				{label}
			</Typography>
			<Typography variant="h6" className="font-bold">
				{value}
			</Typography>
			{hint && (
				<Typography variant="caption" color="text.secondary" component="div">
					{hint}
				</Typography>
			)}
		</Paper>
	);
}

/** Um serviço sozinho: números do ano, comparação com o ano anterior e receita mês a mês. */
function ServiceDetail({ s, year }: { s: ServiceRow; year: number }) {
	const [chart, setChart] = usePersistentState<ViewChart>("comercial.services.detailChart", "bars");
	return (
		<div className="flex flex-col gap-3">
			<div className="grid gap-2 grid-cols-2 lg:grid-cols-4">
				<Kpi
					label="Receita ganha"
					value={formatCurrency(s.amount)}
					hint={<YearDelta current={s.amount} previous={s.prevAmount} money label={`${year - 1}`} />}
				/>
				<Kpi
					label="Negócios ganhos"
					value={s.won}
					hint={<YearDelta current={s.won} previous={s.prevWon} label={`${year - 1}`} />}
				/>
				<Kpi label="Ticket médio" value={s.won ? formatCurrency(s.avgTicket) : "-"} />
				<Kpi
					label="Conversão"
					value={s.winRate === null ? "-" : formatPercent(s.winRate)}
					hint={`${s.won} ganho(s) x ${s.lost} declinado(s)`}
				/>
				<Kpi
					label="Ciclo de venda"
					value={s.avgCycleDays === null ? "-" : `${s.avgCycleDays} dias`}
					hint="Da criação ao ganho"
				/>
				<Kpi
					label="Pipeline em andamento"
					value={formatCurrency(s.openAmount)}
					hint={`${s.openCount} negócio(s) · ponderado ${formatCompactCurrency(s.weighted)}`}
				/>
				<Kpi
					label="Perdido no ano"
					value={formatCurrency(s.lostAmount)}
					hint={s.topLossReason ? `Motivo mais comum: ${DECLINE_LABELS[s.topLossReason]}` : undefined}
				/>
				<Kpi label="Novos negócios no ano" value={s.created} />
			</div>
			<div className="flex items-center justify-between gap-2">
				<Typography variant="body2" className="font-semibold">
					Receita ganha por mês
				</Typography>
				<ChartTypePicker value={chart} onChange={setChart} options={["bars", "line", "table"]} />
			</div>
			<ChartView
				groups={s.monthly.map((m) => ({
					key: m.month,
					label: formatMonth(m.month).slice(0, 3),
					value: m.amount,
					count: m.won,
				}))}
				chart={chart}
				additive
				format={formatCompactCurrency}
				groupLabel="Mês"
				valueLabel="Receita"
				height={240}
			/>
		</div>
	);
}

/**
 * Gestão por serviço: compara os serviços entre si (receita, ticket, conversão, ciclo e pipeline)
 * e abre cada um individualmente.
 */
export function ServicesView({
	ownerId,
	serviceId,
	serviceName,
}: { ownerId?: string; serviceId?: number; serviceName?: string }) {
	const [year, setYear] = useState(new Date().getFullYear());
	const [measure, setMeasure] = usePersistentState<Measure>("comercial.services.measure", "amount");
	const [chart, setChart] = usePersistentState<ViewChart>("comercial.services.chart", "hbars");
	const [selected, setSelected] = useState<number | "">("");
	const { data, isLoading } = useGetServicesDashboardQuery({ year, ownerId, serviceId });
	const d = data?.data;
	if (isLoading || !d) return <LoadingContent />;
	const rows = d.services;
	const current = rows.find((s) => s.serviceId === (serviceId ?? selected)) ?? rows[0];
	const values = rows.map((s) => ({ s, v: s[measure] })).filter((r): r is { s: ServiceRow; v: number } => r.v !== null);
	const additive = measure === "amount" || measure === "openAmount";

	return (
		<div className="flex flex-col gap-4">
			<div className="flex justify-end items-center gap-1">
				<button type="button" aria-label="Ano anterior" onClick={() => setYear(year - 1)} className="p-1">
					<ChevronLeft size={18} />
				</button>
				<Typography className="font-bold">{year}</Typography>
				<button type="button" aria-label="Próximo ano" onClick={() => setYear(year + 1)} className="p-1">
					<ChevronRight size={18} />
				</button>
			</div>
			<GoalVsActual serviceId={serviceId} serviceName={serviceName} />
			<Alert severity="info" variant="outlined">
				Aqui está a <b>receita</b> de cada serviço, não o lucro. Para saber qual é mais <b>rentável</b>, falta o custo
				de entrega de cada serviço (horas da equipe, terceiros, comissão de parceiros), que o CRM ainda não guarda.
			</Alert>
			{!rows.length ? (
				<EmptyState title="Nenhum negócio no período" />
			) : (
				<>
					<Box
						title="Comparar serviços"
						action={
							<div className="flex items-center gap-2">
								<ChartTypePicker value={chart} onChange={setChart} options={["hbars", "bars", "table"]} />
								<TextField
									select
									size="small"
									value={measure}
									onChange={(e) => setMeasure(e.target.value as Measure)}
									aria-label="Medida"
									className="w-60"
								>
									{MEASURES.map((m) => (
										<MenuItem key={m.value} value={m.value}>
											{m.label}
										</MenuItem>
									))}
								</TextField>
							</div>
						}
					>
						<ChartView
							groups={values
								.sort((a, b) => b.v - a.v)
								.map(({ s, v }) => ({ key: String(s.serviceId), label: s.service, value: v, count: s.won }))}
							chart={chart}
							additive={additive}
							format={(v) => formatMeasure(measure, v)}
							groupLabel="Serviço"
							valueLabel={MEASURES.find((m) => m.value === measure)?.label}
							height={Math.max(220, values.length * 36)}
							onDrill={(key) => setSelected(Number(key))}
						/>
					</Box>
					<Box title="Todos os serviços lado a lado">
						<div className="overflow-x-auto">
							<Table size="small">
								<TableHead>
									<TableRow>
										<TableCell>Serviço</TableCell>
										<TableCell align="right">Receita</TableCell>
										<TableCell align="right">vs. {year - 1}</TableCell>
										<TableCell align="right">Ganhos</TableCell>
										<TableCell align="right">Ticket</TableCell>
										<TableCell align="right">Conversão</TableCell>
										<TableCell align="right">Ciclo</TableCell>
										<TableCell align="right">Pipeline</TableCell>
										<TableCell align="right">Perdido</TableCell>
									</TableRow>
								</TableHead>
								<TableBody>
									{rows.map((s) => (
										<TableRow
											key={s.serviceId}
											hover
											selected={current?.serviceId === s.serviceId}
											onClick={() => setSelected(s.serviceId)}
											className="cursor-pointer"
										>
											<TableCell>
												<div className="font-semibold">{s.service}</div>
												<div className="text-xs opacity-60">{s.line}</div>
											</TableCell>
											<TableCell align="right" className="font-semibold">
												{formatCompactCurrency(s.amount)}
											</TableCell>
											<TableCell align="right" className="text-xs">
												{s.prevAmount ? (
													<span className={s.amount >= s.prevAmount ? "text-green-700" : "text-red-600"}>
														{s.amount >= s.prevAmount ? "▲" : "▼"}{" "}
														{formatPercent(Math.abs(s.amount - s.prevAmount) / s.prevAmount)}
													</span>
												) : (
													"-"
												)}
											</TableCell>
											<TableCell align="right">{s.won}</TableCell>
											<TableCell align="right">{s.won ? formatCompactCurrency(s.avgTicket) : "-"}</TableCell>
											<TableCell align="right">{s.winRate === null ? "-" : formatPercent(s.winRate)}</TableCell>
											<TableCell align="right">{s.avgCycleDays === null ? "-" : `${s.avgCycleDays} d`}</TableCell>
											<TableCell align="right">{formatCompactCurrency(s.openAmount)}</TableCell>
											<TableCell align="right">{s.lost ? formatCompactCurrency(s.lostAmount) : "-"}</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						</div>
						<Typography variant="caption" color="text.secondary">
							Clique num serviço (na tabela ou no gráfico) para ver só ele. Conversão = ganhos ÷ (ganhos + declinados)
							no ano. Ciclo = dias da criação do negócio até o ganho.
						</Typography>
					</Box>
					{current && (
						<Box
							title={`Serviço: ${current.service}`}
							action={
								<TextField
									select
									size="small"
									value={current.serviceId}
									onChange={(e) => setSelected(Number(e.target.value))}
									aria-label="Serviço"
									className="w-64"
								>
									{rows.map((s) => (
										<MenuItem key={s.serviceId} value={s.serviceId}>
											{s.service}
										</MenuItem>
									))}
								</TextField>
							}
						>
							<ServiceDetail s={current} year={d.year} />
						</Box>
					)}
					<ProbabilityNotice info={d.probabilities} />
				</>
			)}
		</div>
	);
}
