import { EmptyState } from "@/components/ui/EmptyState";
import { ChartTypePicker } from "@/features/charts/ChartTypePicker";
import { ChartView } from "@/features/charts/ChartView";
import { StageChip, formatMonth } from "@/features/deals/components";
import { STAGE_META } from "@/features/deals/constants";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useGetArrivalsQuery } from "@/store/api/endpoints";
import type { MeetingStats, ProbabilitySummary, StageMoney, ViewChart } from "@/store/api/types";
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
import type { ReactNode } from "react";
import { Link } from "react-router";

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

/**
 * Aviso quando a previsão ponderada usa chances genéricas de mercado, e não a taxa real da LocX.
 * Quem é gestor vê o caminho para trocar em Metas.
 */
export function ProbabilityNotice({ info }: { info: ProbabilitySummary }) {
	if (!info.usesDefaults) return null;
	const generic = Object.entries(info.origin)
		.filter(([, origin]) => origin === "default")
		.map(([stage]) => `${STAGE_META[stage as keyof typeof STAGE_META].label} ${info.values[stage as "NEW_LEAD"]}%`);
	return (
		<Alert severity="warning" variant="outlined">
			<b>Previsão ponderada com chance genérica, não com dados da LocX</b> ({generic.join(", ")}). Use como referência,
			não como número para cobrar. A gestão troca pelo histórico real em <Link to="/metas">Metas</Link>.
		</Alert>
	);
}

/** Quanto dinheiro está em cada etapa, quanto está parado além do prazo e quanto vale ponderado. */
export function StageMoneyTable({
	stages,
	ownerId,
	probabilities,
}: {
	stages: StageMoney[];
	ownerId?: string;
	probabilities?: ProbabilitySummary;
}) {
	const total = stages.reduce((a, s) => a + s.amount, 0);
	const stalled = stages.reduce((a, s) => a + s.stalledAmount, 0);
	const drill = (stage: string) => {
		const params = new URLSearchParams({ stage, status: "OPEN", label: STAGE_META[stage as "NEW_LEAD"].label });
		if (ownerId) params.set("ownerId", ownerId);
		return `/negocios?${params}`;
	};
	return (
		<div className="flex flex-col gap-2">
			<div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
				<span>
					Em andamento: <b>{formatCurrency(total)}</b>
				</span>
				<span>
					Parado além do prazo:{" "}
					<b className={stalled ? "text-red-600 dark:text-red-400" : ""}>{formatCurrency(stalled)}</b>
					{total > 0 && <span className="opacity-70"> ({formatPercent(stalled / total)})</span>}
				</span>
			</div>
			<div className="overflow-x-auto">
				<Table size="small">
					<TableHead>
						<TableRow>
							<TableCell>Etapa</TableCell>
							<TableCell align="right">Negócios</TableCell>
							<TableCell>Valor em R$</TableCell>
							<TableCell align="right">Parado (R$)</TableCell>
							<TableCell align="right">Ponderado</TableCell>
						</TableRow>
					</TableHead>
					<TableBody>
						{stages.map((s) => (
							<TableRow key={s.stage}>
								<TableCell>
									<StageChip stage={s.stage} />
								</TableCell>
								<TableCell align="right">
									<Link to={drill(s.stage)} className="hover:underline">
										{s.count}
									</Link>
								</TableCell>
								<TableCell sx={{ minWidth: 160 }}>
									<div className="flex items-center gap-2">
										<div className="flex-1 h-2.5 rounded bg-gray-500/15 overflow-hidden">
											<div
												className="h-full rounded"
												style={{
													width: `${total ? (s.amount / total) * 100 : 0}%`,
													background: STAGE_META[s.stage].color,
												}}
											/>
										</div>
										<span className="tabular-nums font-semibold whitespace-nowrap">
											{formatCompactCurrency(s.amount)}
										</span>
									</div>
								</TableCell>
								<TableCell align="right" className="whitespace-nowrap">
									{s.stalledCount ? (
										<span className="text-red-600 dark:text-red-400 font-semibold">
											{formatCompactCurrency(s.stalledAmount)}{" "}
											<span className="font-normal opacity-80">({s.stalledCount})</span>
										</span>
									) : (
										"-"
									)}
								</TableCell>
								<TableCell align="right" className="whitespace-nowrap">
									{formatCompactCurrency(s.weighted)}{" "}
									<Typography
										variant="caption"
										color={probabilities?.origin[s.stage] === "default" ? "warning.main" : "text.secondary"}
										title={probabilities?.origin[s.stage] === "default" ? "Chance genérica" : "Chance da etapa"}
									>
										({s.probability}%)
									</Typography>
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</div>
			<Typography variant="caption" color="text.secondary">
				"Parado" é o negócio sem mudar de etapa além do prazo combinado (Novo lead 3 dias, Pré-atendimento 7,
				Apresentação e Proposta 14, Contrato 10).
			</Typography>
		</div>
	);
}

function Tile({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: string }) {
	return (
		<Paper variant="outlined" className="p-3">
			<Typography variant="caption" color="text.secondary" className="uppercase tracking-wide">
				{label}
			</Typography>
			<Typography variant="h6" className="font-bold" color={tone}>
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

/** Reuniões marcadas x realizadas e online x presencial, com o mesmo período do ano anterior quando houver. */
export function MeetingsSummary({ stats, previous }: { stats: MeetingStats; previous?: MeetingStats }) {
	const pastScheduled = stats.held + stats.notHeld;
	if (!stats.scheduled && !previous?.scheduled) return <EmptyState compact title="Nenhuma reunião no período" />;
	return (
		<div className="flex flex-col gap-3">
			<div className="grid gap-2 grid-cols-2 md:grid-cols-4">
				<Tile
					label="Marcadas"
					value={stats.scheduled}
					hint={previous ? <YearDelta current={stats.scheduled} previous={previous.scheduled} /> : undefined}
				/>
				<Tile
					label="Realizadas"
					value={stats.held}
					tone="success.main"
					hint={
						pastScheduled
							? `${formatPercent(stats.held / pastScheduled)} das que já passaram`
							: previous && <YearDelta current={stats.held} previous={previous.held} />
					}
				/>
				<Tile
					label="Não realizadas"
					value={stats.notHeld}
					tone={stats.notHeld ? "error.main" : undefined}
					hint="Data passou e não foi marcada como feita"
				/>
				<Tile label="Por vir" value={stats.upcoming} hint="Agendadas, ainda não aconteceram" />
			</div>
			<div className="grid gap-2 grid-cols-2 md:grid-cols-3">
				<Tile label="Online" value={stats.online} hint={`${stats.heldOnline} realizada(s)`} />
				<Tile label="Presencial" value={stats.inPerson} hint={`${stats.heldInPerson} realizada(s)`} />
				{stats.noChannel > 0 && (
					<Tile
						label="Sem canal informado"
						value={stats.noChannel}
						tone="warning.main"
						hint="Informe online ou presencial ao marcar"
					/>
				)}
			</div>
		</div>
	);
}

const PERIOD_OPTIONS = [30, 90, 180, 365];

/** Rótulo do período: semana "07/12" ou mês "dez/26". */
const periodLabel = (period: string, group: "week" | "month") =>
	group === "week" ? `${period.slice(8, 10)}/${period.slice(5, 7)}` : formatMonth(period);

/**
 * Chegadas de leads por canal ao longo do tempo. Junta a origem do negócio, os pontos de contato (site, RD,
 * WhatsApp/OpenBot) e as ferramentas do CRM (prospecção, base fria, feiras e parceiros).
 */
export function ArrivalsBlock({ ownerId }: { ownerId?: string }) {
	const [days, setDays] = usePersistentState("comercial.dashboard.arrivalsDays", 90);
	const [chart, setChart] = usePersistentState<ViewChart>("comercial.dashboard.arrivalsChart", "bars");
	const { data } = useGetArrivalsQuery({ days, ownerId });
	const a = data?.data;
	const series = (a?.channels ?? []).map((c) => ({ key: c.channel, label: c.channel }));
	const groups = (a?.periods ?? []).map((p) => ({
		key: p.period,
		label: periodLabel(p.period, a?.group ?? "week"),
		value: p.total,
		count: p.total,
		series: Object.fromEntries(Object.entries(p.byChannel).map(([k, v]) => [k, { value: v, count: v }])),
	}));
	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<Typography variant="body2">
					<b>{a?.total ?? 0}</b> lead(s) nos últimos {days} dias
					{a && (
						<>
							{" · "}
							<YearDelta current={a.total} previous={a.previousTotal} label="mesmo período do ano anterior" />
						</>
					)}
				</Typography>
				<div className="flex items-center gap-2">
					<ChartTypePicker value={chart} onChange={setChart} options={["bars", "line", "table"]} />
					<TextField
						select
						size="small"
						value={days}
						onChange={(e) => setDays(Number(e.target.value))}
						aria-label="Período"
						className="w-40"
					>
						{PERIOD_OPTIONS.map((n) => (
							<MenuItem key={n} value={n}>
								Últimos {n} dias
							</MenuItem>
						))}
					</TextField>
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
									<TableCell align="right">Ano anterior</TableCell>
									<TableCell align="right">Valor dos leads</TableCell>
									<TableCell align="right">Ganhos</TableCell>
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
										<TableCell align="right">{c.previous}</TableCell>
										<TableCell align="right">{formatCompactCurrency(c.amount)}</TableCell>
										<TableCell align="right">{c.won}</TableCell>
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
