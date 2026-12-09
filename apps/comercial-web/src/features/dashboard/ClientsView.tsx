import { LoadingContent } from "@/components/feedback/LoadingContent";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChartTypePicker } from "@/features/charts/ChartTypePicker";
import { ChartView } from "@/features/charts/ChartView";
import { HEALTH_META } from "@/features/growth/constants";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useGetClientsDashboardQuery } from "@/store/api/endpoints";
import type { ViewChart } from "@/store/api/types";
import { formatCompactCurrency, formatCurrency, formatPercent } from "@/utils/formatters";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Trophy } from "lucide-react";
import type { ReactNode } from "react";

type Measure = "amount" | "deals";
const fmt = (measure: Measure) => (v: number) => (measure === "amount" ? formatCompactCurrency(v) : String(v));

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
		<Paper variant="outlined" className="p-4">
			<Typography variant="caption" color="text.secondary" className="uppercase tracking-wide">
				{label}
			</Typography>
			<Typography variant="h5" className="font-bold">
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

function MeasurePicker({ value, onChange }: { value: Measure; onChange: (m: Measure) => void }) {
	return (
		<TextField
			select
			size="small"
			value={value}
			onChange={(e) => onChange(e.target.value as Measure)}
			aria-label="Medida"
			className="w-40"
		>
			<MenuItem value="amount">Valor (R$)</MenuItem>
			<MenuItem value="deals">Quantidade</MenuItem>
		</TextField>
	);
}

/**
 * Visão de clientes: quantos clientes e serviços contratados, qual serviço domina em cada segmento
 * (em valor e em quantidade) e quais mercados são mais atrativos (ticket, conversão e pipeline).
 */
export function ClientsView({ serviceId }: { serviceId?: number }) {
	const { data, isLoading } = useGetClientsDashboardQuery({ serviceId });
	const [serviceChart, setServiceChart] = usePersistentState<ViewChart>("comercial.clients.serviceChart", "hbars");
	const [serviceMeasure, setServiceMeasure] = usePersistentState<Measure>("comercial.clients.serviceMeasure", "amount");
	const [matrixMeasure, setMatrixMeasure] = usePersistentState<Measure>("comercial.clients.matrixMeasure", "amount");
	const [segmentChart, setSegmentChart] = usePersistentState<ViewChart>("comercial.clients.segmentChart", "hbars");
	const d = data?.data;
	if (isLoading || !d) return <LoadingContent />;
	if (!d.totals.wonDeals && !d.bySegment.length) return <EmptyState title="Ainda não há clientes com negócio ganho" />;

	const services = d.byService.map((s) => ({ key: s.service, label: s.service }));
	const segments = d.bySegment.filter((s) => s.wonDeals > 0);
	const healthTotal = d.byHealth.reduce((a, h) => a + h.count, 0);
	// Mercado mais atrativo: maior valor ganho; desempate pela conversão
	const best = [...segments].sort((a, b) => b.amount - a.amount || (b.winRate ?? 0) - (a.winRate ?? 0))[0];

	return (
		<div className="flex flex-col gap-4">
			<div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
				<Kpi label="Clientes" value={d.totals.clients} hint={`${d.totals.wonDeals} serviço(s) contratado(s)`} />
				<Kpi label="Valor contratado" value={formatCurrency(d.totals.amount)} />
				<Kpi label="Ticket médio" value={formatCurrency(d.totals.avgTicket)} hint="Por serviço contratado" />
				<Kpi
					label="Novos negócios com clientes"
					value={formatCurrency(d.totals.expansionAmount)}
					hint={`${d.totals.expansionDeals} em andamento (expansão)`}
				/>
			</div>
			{best && (
				<Paper variant="outlined" className="p-4 flex items-start gap-3">
					<Trophy size={20} className="text-amber-500 shrink-0 mt-0.5" aria-hidden />
					<Typography variant="body2">
						Mercado que mais trouxe receita: <b>{best.segment}</b>, com {formatCurrency(best.amount)} em {best.wonDeals}{" "}
						serviço(s) para {best.clients} cliente(s)
						{best.winRate !== null && <> e conversão de {formatPercent(best.winRate)}</>}. Serviço que domina:{" "}
						<b>{best.topServiceByAmount}</b> em valor
						{best.topServiceByDeals !== best.topServiceByAmount && (
							<>
								{" "}
								e <b>{best.topServiceByDeals}</b> em quantidade
							</>
						)}
						.
					</Typography>
				</Paper>
			)}
			<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
				<Box
					title="Serviços contratados"
					action={
						<div className="flex items-center gap-2">
							<ChartTypePicker
								value={serviceChart}
								onChange={setServiceChart}
								options={["hbars", "bars", "donut", "table"]}
							/>
							<MeasurePicker value={serviceMeasure} onChange={setServiceMeasure} />
						</div>
					}
				>
					<ChartView
						groups={d.byService.map((s) => ({
							key: s.service,
							label: s.service,
							value: serviceMeasure === "amount" ? s.amount : s.deals,
							count: s.deals,
						}))}
						chart={serviceChart}
						additive
						format={fmt(serviceMeasure)}
						groupLabel="Serviço"
						valueLabel={serviceMeasure === "amount" ? "Valor" : "Serviços"}
						height={300}
					/>
				</Box>
				<Box
					title="Valor contratado por segmento"
					action={
						<ChartTypePicker value={segmentChart} onChange={setSegmentChart} options={["hbars", "bars", "donut"]} />
					}
				>
					<ChartView
						groups={segments.map((s) => ({ key: s.segment, label: s.segment, value: s.amount, count: s.wonDeals }))}
						chart={segmentChart}
						additive
						format={formatCompactCurrency}
						groupLabel="Segmento"
						valueLabel="Valor"
						height={300}
					/>
				</Box>
			</div>
			<Box
				title="Qual serviço domina em cada segmento"
				action={<MeasurePicker value={matrixMeasure} onChange={setMatrixMeasure} />}
			>
				<Typography variant="caption" color="text.secondary">
					Quanto mais escuro, maior. Linhas são os segmentos das empresas; colunas, os serviços contratados.
				</Typography>
				<ChartView
					groups={segments.map((s) => ({
						key: s.segment,
						label: s.segment,
						value: matrixMeasure === "amount" ? s.amount : s.wonDeals,
						count: s.wonDeals,
						series: Object.fromEntries(
							Object.entries(s.services)
								.filter(([, v]) => v.deals > 0)
								.map(([k, v]) => [k, { value: matrixMeasure === "amount" ? v.amount : v.deals, count: v.deals }]),
						),
					}))}
					series={services}
					chart="heatmap"
					additive
					format={fmt(matrixMeasure)}
					groupLabel="Segmento"
				/>
			</Box>
			<Box title="Atratividade por segmento">
				<div className="overflow-x-auto">
					<Table size="small">
						<TableHead>
							<TableRow>
								<TableCell>Segmento</TableCell>
								<TableCell align="right">Clientes</TableCell>
								<TableCell align="right">Valor ganho</TableCell>
								<TableCell align="right">Ticket médio</TableCell>
								<TableCell align="right">Conversão</TableCell>
								<TableCell align="right">Em andamento</TableCell>
								<TableCell>Serviço que domina</TableCell>
							</TableRow>
						</TableHead>
						<TableBody>
							{d.bySegment.map((s) => (
								<TableRow key={s.segment}>
									<TableCell className="font-semibold">{s.segment}</TableCell>
									<TableCell align="right">{s.clients}</TableCell>
									<TableCell align="right">{formatCompactCurrency(s.amount)}</TableCell>
									<TableCell align="right">{s.wonDeals ? formatCompactCurrency(s.avgTicket) : "-"}</TableCell>
									<TableCell align="right">{s.winRate === null ? "-" : formatPercent(s.winRate)}</TableCell>
									<TableCell align="right" className="whitespace-nowrap">
										{formatCompactCurrency(s.openAmount)} <span className="opacity-60">({s.openDeals})</span>
									</TableCell>
									<TableCell className="text-xs">
										{s.topServiceByAmount ?? "-"}
										{s.topServiceByDeals && s.topServiceByDeals !== s.topServiceByAmount && (
											<span className="opacity-70"> · em qtde.: {s.topServiceByDeals}</span>
										)}
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
				<Typography variant="caption" color="text.secondary">
					Conversão = ganhos ÷ (ganhos + declinados) no segmento. Empresas sem segmento aparecem como "Sem segmento":
					preencher o segmento no cadastro deixa esta análise mais certa.
				</Typography>
			</Box>
			{healthTotal > 0 && (
				<Box title="Saúde da carteira">
					<div className="flex h-4 rounded overflow-hidden">
						{d.byHealth.map((h) => (
							<div
								key={h.health ?? "none"}
								title={`${h.health ? HEALTH_META[h.health].label : "Sem avaliação"}: ${h.count}`}
								style={{
									width: `${(h.count / healthTotal) * 100}%`,
									background: h.health ? HEALTH_META[h.health].color : "#9ca3af",
								}}
							/>
						))}
					</div>
					<div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
						{d.byHealth.map((h) => (
							<span key={h.health ?? "none"} className="flex items-center gap-1.5">
								<span
									className="inline-block w-2.5 h-2.5 rounded-full"
									style={{ background: h.health ? HEALTH_META[h.health].color : "#9ca3af" }}
								/>
								{h.health ? HEALTH_META[h.health].label : "Sem avaliação"}: <b>{h.count}</b>
							</span>
						))}
					</div>
				</Box>
			)}
		</div>
	);
}
