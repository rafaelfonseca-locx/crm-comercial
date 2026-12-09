import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { EmptyState } from "@/components/ui/EmptyState";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { ChartTypePicker } from "@/features/charts/ChartTypePicker";
import { ChartView } from "@/features/charts/ChartView";
import { ExportMenu } from "@/features/charts/ExportMenu";
import { SavedViewCard } from "@/features/charts/ViewPanel";
import type { ExportTable } from "@/features/charts/export";
import { categoricalColors } from "@/features/charts/palette";
import { CONTRACT_STAGE_META } from "@/features/contracts/constants";
import { ClientsView } from "@/features/dashboard/ClientsView";
import { CycleView } from "@/features/dashboard/CycleView";
import { ServicesView } from "@/features/dashboard/ServicesView";
import {
	ArrivalsBlock,
	MeetingsSummary,
	ProbabilityNotice,
	StageMoneyTable,
	YearDelta,
} from "@/features/dashboard/blocks";
import { StageChip, formatMonth } from "@/features/deals/components";
import { DECLINE_LABELS, STAGE_META } from "@/features/deals/constants";
import { MEETING_KIND_LABELS } from "@/features/deals/constants";
import { useAuth } from "@/hooks/useAuth";
import { useIsDarkMode } from "@/hooks/useIsDarkMode";
import { usePersistentState } from "@/hooks/usePersistentState";
import {
	useGetDirectorDashboardQuery,
	useGetManagerDashboardQuery,
	useGetSellerDashboardQuery,
	useGetUsersQuery,
} from "@/store/api/endpoints";
import { useGetCascadeQuery, useGetSavedViewsQuery } from "@/store/api/growthApi";
import type { DealStage, DirectorDashboard, ManagerDashboard, MeetingKind, ViewChart } from "@/store/api/types";
import { formatCompactCurrency, formatCurrency, formatPercent, formatShortDate } from "@/utils/formatters";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { BarPlot } from "@mui/x-charts/BarChart";
import { ChartsAxisHighlight } from "@mui/x-charts/ChartsAxisHighlight";
import { ChartsGrid } from "@mui/x-charts/ChartsGrid";
import { ChartsLegend } from "@mui/x-charts/ChartsLegend";
import { ChartsTooltip } from "@mui/x-charts/ChartsTooltip";
import { ChartsXAxis } from "@mui/x-charts/ChartsXAxis";
import { ChartsYAxis } from "@mui/x-charts/ChartsYAxis";
import { LinePlot, MarkPlot } from "@mui/x-charts/LineChart";
import { ResponsiveChartContainer } from "@mui/x-charts/ResponsiveChartContainer";
import { AlertTriangle, ChevronLeft, ChevronRight, LayoutDashboard, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { useRef, useState } from "react";
import { Link } from "react-router";

/** Link de drill-down: abre a lista de negócios já filtrada. */
function Drill({ to, children }: { to: Record<string, string | undefined>; children: ReactNode }) {
	const params = new URLSearchParams(Object.entries(to).filter((e): e is [string, string] => !!e[1]));
	return (
		<Link to={`/negocios?${params}`} className="hover:underline" title="Ver os negócios">
			{children}
		</Link>
	);
}

type View = "seller" | "manager" | "director" | "services" | "cycle" | "clients" | "custom";

/**
 * Cartão do painel. Com `exportRows`, ganha o botão Exportar (Excel, CSV, imagem do gráfico e PDF).
 * As colunas exportadas são as da tabela/lista do cartão, com os números sem abreviação.
 */
function Card({
	title,
	children,
	action,
	exportRows,
	className = "",
}: {
	title: string;
	children: ReactNode;
	action?: ReactNode;
	exportRows?: () => Omit<ExportTable, "title">;
	className?: string;
}) {
	const ref = useRef<HTMLDivElement>(null);
	return (
		<Paper variant="outlined" className={`p-4 flex flex-col gap-3 min-w-0 ${className}`}>
			<div className="flex items-center justify-between gap-2 flex-wrap">
				<Typography variant="subtitle2" className="font-bold">
					{title}
				</Typography>
				<div className="flex items-center gap-1 flex-wrap">
					{action}
					{exportRows && <ExportMenu chartRef={ref} getTable={() => ({ title, ...exportRows() })} />}
				</div>
			</div>
			<div ref={ref} className="flex flex-col gap-3 min-w-0">
				{children}
			</div>
		</Paper>
	);
}

const dealRow = (d: {
	id: number;
	company: { name: string };
	service: { name: string };
	owner?: { name: string } | null;
	stage?: DealStage;
	amount?: number;
}) => ({
	company: d.company.name,
	service: d.service.name,
	owner: d.owner?.name ?? "",
	stage: d.stage ? STAGE_META[d.stage].label : "",
	amount: d.amount,
	link: `${window.location.origin}/negocios/${d.id}`,
});
const DEAL_COLUMNS = [
	{ key: "company", label: "Empresa" },
	{ key: "service", label: "Serviço" },
	{ key: "owner", label: "Responsável" },
	{ key: "stage", label: "Etapa" },
	{ key: "amount", label: "Valor", type: "currency" as const },
];

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
	return (
		<Paper variant="outlined" className="p-4">
			<Typography variant="caption" color="text.secondary" className="uppercase tracking-wide">
				{label}
			</Typography>
			<Typography variant="h5" className="font-bold">
				{value}
			</Typography>
			{hint && (
				<Typography variant="caption" color="text.secondary">
					{hint}
				</Typography>
			)}
		</Paper>
	);
}

function Progress({ value, goal }: { value: number; goal: number }) {
	const pct = goal > 0 ? Math.min(100, (value / goal) * 100) : 0;
	return (
		<div className="flex items-center gap-2 min-w-32">
			<LinearProgress variant="determinate" value={pct} className="flex-1 h-2 rounded" />
			<Typography variant="caption" className="w-10 text-right">
				{goal > 0 ? `${Math.round((value / goal) * 100)}%` : "-"}
			</Typography>
		</div>
	);
}

function DealLink({ deal }: { deal: { id: number; company: { name: string }; service: { name: string } } }) {
	return (
		<Link to={`/negocios/${deal.id}`} className="hover:underline">
			<span className="font-semibold">{deal.company.name}</span>
			<span className="opacity-70"> · {deal.service.name}</span>
		</Link>
	);
}

function SimpleList<T>({
	items,
	render,
	empty,
}: {
	items: T[];
	render: (item: T) => ReactNode;
	empty: string;
}) {
	if (!items.length) return <EmptyState compact title={empty} />;
	return <div className="flex flex-col divide-y divide-gray-500/15">{items.map(render)}</div>;
}

// ---------------------------------------------------------------- Vendedor

function SellerView({ userId }: { userId?: string }) {
	const { user } = useAuth();
	const { data, isLoading } = useGetSellerDashboardQuery({ userId });
	const d = data?.data;
	if (isLoading || !d) return <LoadingContent />;
	return (
		<div className="flex flex-col gap-4">
			<div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
				<Stat
					label={`Ganho em ${formatMonth(d.month)} (R$)`}
					value={formatCurrency(d.won)}
					hint={
						<div className="flex flex-col gap-0.5">
							{d.goal > 0 ? (
								<>
									<span>Meta {formatCurrency(d.goal)}</span>
									<Progress value={d.won} goal={d.goal} />
								</>
							) : (
								<span>Sem meta em R$ cadastrada</span>
							)}
							<YearDelta current={d.won} previous={d.lastYear.won} money label="mesmo mês do ano anterior" />
						</div>
					}
				/>
				<Stat
					label="Negócios ganhos no mês"
					value={d.goalCount > 0 ? `${d.wonCount} de ${d.goalCount}` : d.wonCount}
					hint={
						<div className="flex flex-col gap-0.5">
							{d.goalCount > 0 ? (
								<Progress value={d.wonCount} goal={d.goalCount} />
							) : (
								<span>Sem meta de quantidade cadastrada</span>
							)}
							<YearDelta current={d.wonCount} previous={d.lastYear.wonCount} label="mesmo mês do ano anterior" />
						</div>
					}
				/>
				<Stat
					label="Previsão do mês (ponderada)"
					value={formatCurrency(d.forecast)}
					hint={`${d.forecastCount} negócio(s) com fechamento previsto para o mês`}
				/>
				<Stat label="Em andamento (R$)" value={formatCurrency(d.openAmount)} hint={`${d.openCount} negócio(s)`} />
			</div>
			<ProbabilityNotice info={d.probabilities} />
			<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
				<Card title="Onde está o meu dinheiro (por etapa)">
					<StageMoneyTable stages={d.byStage} ownerId={userId ?? user?.id} probabilities={d.probabilities} />
				</Card>
				<Card title={`Reuniões em ${formatMonth(d.month)}`}>
					<MeetingsSummary stats={d.meetings} />
				</Card>
			</div>
			<Card title="Chegada de leads por canal">
				<ArrivalsBlock ownerId={userId ?? user?.id} />
			</Card>
			<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
				<Card
					title={`Tarefas atrasadas (${d.tasks.overdue.length})`}
					exportRows={() => ({
						columns: [
							{ key: "title", label: "Tarefa" },
							{ key: "company", label: "Empresa" },
							{ key: "service", label: "Serviço" },
							{ key: "due", label: "Prazo" },
						],
						rows: d.tasks.overdue.map((t) => ({
							title: t.title,
							company: t.deal.company.name,
							service: t.deal.service.name,
							due: t.dueAt ? formatShortDate(t.dueAt) : "",
						})),
					})}
				>
					<SimpleList
						items={d.tasks.overdue}
						empty="Nenhuma tarefa atrasada"
						render={(t) => (
							<div key={t.id} className="py-2 text-sm flex justify-between gap-2">
								<div>
									<div>{t.title}</div>
									<DealLink deal={t.deal} />
								</div>
								<Typography variant="caption" color="error">
									{t.dueAt ? formatShortDate(t.dueAt) : ""}
								</Typography>
							</div>
						)}
					/>
				</Card>
				<Card title={`Tarefas de hoje (${d.tasks.today.length})`}>
					<SimpleList
						items={d.tasks.today}
						empty="Nada para hoje"
						render={(t) => (
							<div key={t.id} className="py-2 text-sm">
								<div>{t.title}</div>
								<DealLink deal={t.deal} />
							</div>
						)}
					/>
				</Card>
				<Card
					title="Negócios sem contato há mais de 7 dias"
					exportRows={() => ({
						columns: [
							...DEAL_COLUMNS,
							{ key: "days", label: "Dias sem contato", type: "number" },
							{ key: "link", label: "Link" },
						],
						rows: d.withoutContact.map((deal) => ({ ...dealRow(deal), days: deal.daysWithoutContact })),
					})}
				>
					<SimpleList
						items={d.withoutContact}
						empty="Todos os negócios com contato recente"
						render={(deal) => (
							<div key={deal.id} className="py-2 text-sm flex justify-between items-center gap-2">
								<DealLink deal={deal} />
								<Typography variant="caption" color="warning.main" className="whitespace-nowrap">
									{deal.daysWithoutContact} dias
								</Typography>
							</div>
						)}
					/>
				</Card>
				<Card title="Propostas vencendo em 7 dias">
					<SimpleList
						items={d.proposalsExpiring}
						empty="Nenhuma proposta perto de vencer"
						render={(p) => (
							<div key={p.id} className="py-2 text-sm flex justify-between items-center gap-2">
								<DealLink deal={{ id: p.dealId, company: p.deal.company, service: p.deal.service }} />
								<Typography variant="caption" className="whitespace-nowrap">
									v{p.version} · vence {formatShortDate(p.validUntil)}
								</Typography>
							</div>
						)}
					/>
				</Card>
			</div>
		</div>
	);
}

// ---------------------------------------------------------------- Gestor

function ManagerView({ ownerId }: { ownerId?: string }) {
	const [days, setDays] = usePersistentState("comercial.dashboard.days", 90);
	const { data, isLoading } = useGetManagerDashboardQuery({ days, ownerId });
	const d = data?.data;
	if (isLoading || !d) return <LoadingContent />;
	return (
		<div className="flex flex-col gap-4">
			<div className="flex justify-end">
				<TextField
					select
					size="small"
					label="Período"
					value={days}
					onChange={(e) => setDays(Number(e.target.value))}
					className="w-44"
				>
					{[30, 60, 90, 180, 365].map((n) => (
						<MenuItem key={n} value={n}>
							Últimos {n} dias
						</MenuItem>
					))}
				</TextField>
			</div>
			<div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
				<Stat
					label="Negócios criados no período"
					value={formatCurrency(d.cohort.createdAmount)}
					hint={
						<div className="flex flex-col gap-0.5">
							<span>{d.cohort.created} negócio(s)</span>
							<YearDelta current={d.cohort.created} previous={d.cohortPrev.created} />
						</div>
					}
				/>
				<Stat
					label="Ganhos (dos criados no período)"
					value={<Drill to={{ status: "WON", ownerId, label: "Ganhos" }}>{formatCurrency(d.cohort.wonAmount)}</Drill>}
					hint={
						<div className="flex flex-col gap-0.5">
							<span>{d.cohort.won} negócio(s)</span>
							<YearDelta current={d.cohort.wonAmount} previous={d.cohortPrev.wonAmount} money />
						</div>
					}
				/>
				<Stat
					label="Declinados (dos criados no período)"
					value={
						<Drill to={{ status: "DECLINED", ownerId, label: "Declinados" }}>
							{formatCurrency(d.cohort.declinedAmount)}
						</Drill>
					}
					hint={
						<div className="flex flex-col gap-0.5">
							<span>{d.cohort.declined} negócio(s)</span>
							<YearDelta current={d.cohort.declined} previous={d.cohortPrev.declined} />
						</div>
					}
				/>
			</div>
			<ProbabilityNotice info={d.probabilities} />
			<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
				<Card title="Dinheiro em cada etapa (e quanto está parado)">
					<StageMoneyTable stages={d.funnel} ownerId={ownerId} probabilities={d.probabilities} />
				</Card>
				<PipelineCard funnel={d.funnel} ownerId={ownerId} />
			</div>
			<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
				<Card title={`Reuniões nos últimos ${d.days} dias`}>
					<MeetingsSummary stats={d.meetings} previous={d.meetingsPrev} />
				</Card>
				<ConversionFunnelCard conversion={d.conversion} days={d.days} />
			</div>
			<Card title="Chegada de leads por canal">
				<ArrivalsBlock ownerId={ownerId} />
			</Card>
			<BottleneckCard conversion={d.conversion} avgDays={d.avgDaysInStage} funnel={d.funnel} stalled={d.stalled} />
			<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
				<Card
					title="Conversão entre etapas"
					exportRows={() => ({
						columns: [
							{ key: "stage", label: "Etapa" },
							{ key: "reached", label: "Chegaram", type: "number" },
							{ key: "advanced", label: "Avançaram", type: "number" },
							{ key: "rate", label: "Taxa", type: "percent" },
							{ key: "days", label: "Dias na etapa (média)", type: "number" },
						],
						rows: d.conversion.map((c) => ({
							stage: STAGE_META[c.stage].label,
							reached: c.reached,
							advanced: c.advanced,
							rate: c.rate,
							days: d.avgDaysInStage.find((a) => a.stage === c.stage)?.days ?? null,
						})),
					})}
				>
					<Table size="small">
						<TableHead>
							<TableRow>
								<TableCell>Etapa</TableCell>
								<TableCell align="right">Chegaram</TableCell>
								<TableCell align="right">Avançaram</TableCell>
								<TableCell align="right">Taxa</TableCell>
								<TableCell align="right">Dias na etapa</TableCell>
							</TableRow>
						</TableHead>
						<TableBody>
							{d.conversion.map((c) => {
								const avg = d.avgDaysInStage.find((a) => a.stage === c.stage);
								return (
									<TableRow key={c.stage}>
										<TableCell>
											<StageChip stage={c.stage} />
										</TableCell>
										<TableCell align="right">{c.reached}</TableCell>
										<TableCell align="right">{c.advanced}</TableCell>
										<TableCell align="right">{c.rate === null ? "-" : formatPercent(c.rate)}</TableCell>
										<TableCell align="right">{avg?.days == null ? "-" : avg.days.toFixed(1)}</TableCell>
									</TableRow>
								);
							})}
						</TableBody>
					</Table>
				</Card>
				<Card
					title="Atividade por executivo"
					exportRows={() => ({
						columns: [
							{ key: "name", label: "Executivo" },
							{ key: "calls", label: "Ligações, e-mails e WhatsApp", type: "number" },
							{ key: "meetings", label: "Reuniões", type: "number" },
							{ key: "followUps", label: "FUPs", type: "number" },
							{ key: "notes", label: "Anotações", type: "number" },
							{ key: "overdue", label: "Atrasadas", type: "number" },
							{ key: "openDeals", label: "Negócios em andamento", type: "number" },
						],
						rows: d.activitiesByUser.map((a) => ({ ...a, name: a.user.name })),
					})}
				>
					<Table size="small">
						<TableHead>
							<TableRow>
								<TableCell>Executivo</TableCell>
								<TableCell align="right">Ligações</TableCell>
								<TableCell align="right">Reuniões</TableCell>
								<TableCell align="right">FUPs</TableCell>
								<TableCell align="right">Atrasadas</TableCell>
								<TableCell align="right">Negócios</TableCell>
							</TableRow>
						</TableHead>
						<TableBody>
							{d.activitiesByUser.map((a) => (
								<TableRow key={a.user.id}>
									<TableCell>
										<div className="flex items-center gap-2">
											<UserAvatar user={a.user} size={22} />
											{a.user.name}
										</div>
									</TableCell>
									<TableCell align="right">{a.calls}</TableCell>
									<TableCell align="right">{a.meetings}</TableCell>
									<TableCell align="right">{a.followUps}</TableCell>
									<TableCell align="right" sx={{ color: a.overdue ? "error.main" : undefined }}>
										{a.overdue}
									</TableCell>
									<TableCell align="right">{a.openDeals}</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</Card>
				<Card
					title="Parados há muito tempo na etapa"
					exportRows={() => ({
						columns: [
							...DEAL_COLUMNS,
							{ key: "days", label: "Dias na etapa", type: "number" },
							{ key: "link", label: "Link" },
						],
						rows: d.stalled.map((deal) => ({ ...dealRow(deal), days: deal.daysInStage })),
					})}
				>
					<SimpleList
						items={d.stalled}
						empty="Nenhum negócio parado"
						render={(deal) => (
							<div key={deal.id} className="py-2 text-sm flex justify-between items-center gap-2">
								<div className="flex items-center gap-2 min-w-0">
									{deal.owner && <UserAvatar user={deal.owner} size={20} />}
									<DealLink deal={deal} />
								</div>
								<div className="flex items-center gap-2 whitespace-nowrap">
									<StageChip stage={deal.stage} />
									<Typography variant="caption" color="warning.main">
										{deal.daysInStage} dias
									</Typography>
								</div>
							</div>
						)}
					/>
				</Card>
				<Card
					title="Reuniões por executivo"
					exportRows={() => ({
						columns: [
							{ key: "name", label: "Executivo" },
							{ key: "total", label: "Marcadas", type: "number" },
							{ key: "held", label: "Realizadas", type: "number" },
							{ key: "notHeld", label: "Não realizadas", type: "number" },
							{ key: "online", label: "Online", type: "number" },
							{ key: "inPerson", label: "Presencial", type: "number" },
							...Object.entries(MEETING_KIND_LABELS).map(([k, label]) => ({ key: k, label, type: "number" as const })),
						],
						rows: d.meetingsByUser.map((m) => ({
							...m.byKind,
							name: m.user.name,
							total: m.total,
							held: m.held,
							notHeld: m.notHeld,
							online: m.online,
							inPerson: m.inPerson,
						})),
					})}
				>
					<Table size="small">
						<TableHead>
							<TableRow>
								<TableCell>Executivo</TableCell>
								<TableCell align="right">Marcadas</TableCell>
								<TableCell align="right">Realizadas</TableCell>
								<TableCell align="right">Online</TableCell>
								<TableCell align="right">Presencial</TableCell>
								<TableCell>Por tipo</TableCell>
							</TableRow>
						</TableHead>
						<TableBody>
							{d.meetingsByUser.map((m) => (
								<TableRow key={m.user.id}>
									<TableCell>
										<div className="flex items-center gap-2">
											<UserAvatar user={m.user} size={22} />
											{m.user.name}
										</div>
									</TableCell>
									<TableCell align="right">{m.total}</TableCell>
									<TableCell align="right">
										{m.held}
										{m.notHeld > 0 && (
											<span className="text-red-600 dark:text-red-400 text-xs"> ({m.notHeld} não)</span>
										)}
									</TableCell>
									<TableCell align="right">{m.online}</TableCell>
									<TableCell align="right">{m.inPerson}</TableCell>
									<TableCell className="text-xs">
										{Object.entries(m.byKind)
											.filter(([, n]) => n > 0)
											.map(([k, n]) => `${MEETING_KIND_LABELS[k as MeetingKind] ?? k}: ${n}`)
											.join(" · ") || "-"}
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</Card>
				<Card
					title="Objeções mais ouvidas"
					exportRows={() => ({
						columns: [
							{ key: "label", label: "Objeção" },
							{ key: "count", label: "Vezes", type: "number" },
							{ key: "resolved", label: "Contornadas", type: "number" },
							{ key: "lost", label: "Perdidos", type: "number" },
						],
						rows: d.objections,
					})}
				>
					<SimpleList
						items={d.objections}
						empty="Nenhuma objeção registrada no período"
						render={(o) => (
							<div key={o.label} className="py-2 text-sm flex justify-between items-center gap-2">
								<span className="min-w-0 break-words">{o.label}</span>
								<span className="whitespace-nowrap text-xs">
									<b>{o.count}x</b> · {o.resolved} contornada(s) · {o.lost} perdido(s)
								</span>
							</div>
						)}
					/>
				</Card>
				<Card
					title="Conversão por origem do lead"
					exportRows={() => ({
						columns: [
							{ key: "source", label: "Origem" },
							{ key: "created", label: "Criados", type: "number" },
							{ key: "won", label: "Ganhos", type: "number" },
							{ key: "declined", label: "Declinados", type: "number" },
							{ key: "rate", label: "Conversão", type: "percent" },
							{ key: "wonAmount", label: "Valor ganho", type: "currency" },
						],
						rows: d.bySource,
					})}
				>
					<Table size="small">
						<TableHead>
							<TableRow>
								<TableCell>Origem</TableCell>
								<TableCell align="right">Criados</TableCell>
								<TableCell align="right">Ganhos</TableCell>
								<TableCell align="right">Declinados</TableCell>
								<TableCell align="right">Conversão</TableCell>
								<TableCell align="right">Valor ganho</TableCell>
							</TableRow>
						</TableHead>
						<TableBody>
							{d.bySource.map((s) => (
								<TableRow key={s.source}>
									<TableCell>{s.source}</TableCell>
									<TableCell align="right">{s.created}</TableCell>
									<TableCell align="right">{s.won}</TableCell>
									<TableCell align="right">{s.declined}</TableCell>
									<TableCell align="right">{s.rate === null ? "-" : formatPercent(s.rate)}</TableCell>
									<TableCell align="right">{formatCompactCurrency(s.wonAmount)}</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</Card>
				{d.byCampaign.some((c) => c.label !== "Sem origem") && (
					<Card
						title="Origem por campanha (primeiro e último toque)"
						exportRows={() => ({
							columns: [
								{ key: "label", label: "Fonte / mídia · campanha" },
								{ key: "firstCreated", label: "1º toque", type: "number" },
								{ key: "firstWon", label: "Ganhos (1º)", type: "number" },
								{ key: "lastCreated", label: "Último toque", type: "number" },
								{ key: "lastWon", label: "Ganhos (último)", type: "number" },
								{ key: "firstWonAmount", label: "Valor ganho (1º)", type: "currency" },
							],
							rows: d.byCampaign,
						})}
					>
						<div className="overflow-x-auto">
							<Table size="small">
								<TableHead>
									<TableRow>
										<TableCell>Fonte / mídia · campanha</TableCell>
										<TableCell align="right">1º toque</TableCell>
										<TableCell align="right">Ganhos (1º)</TableCell>
										<TableCell align="right">Último toque</TableCell>
										<TableCell align="right">Ganhos (último)</TableCell>
										<TableCell align="right">Valor ganho (1º)</TableCell>
									</TableRow>
								</TableHead>
								<TableBody>
									{d.byCampaign.map((c) => (
										<TableRow key={c.label}>
											<TableCell className="break-words">{c.label}</TableCell>
											<TableCell align="right">{c.firstCreated}</TableCell>
											<TableCell align="right">{c.firstWon}</TableCell>
											<TableCell align="right">{c.lastCreated}</TableCell>
											<TableCell align="right">{c.lastWon}</TableCell>
											<TableCell align="right">{formatCompactCurrency(c.firstWonAmount)}</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						</div>
					</Card>
				)}
				<Card
					title={`Contratos pendentes de assinatura (${d.contractsPending.length})`}
					exportRows={() => ({
						columns: [
							{ key: "company", label: "Empresa" },
							{ key: "stage", label: "Etapa" },
							{ key: "owner", label: "Responsável" },
							{ key: "days", label: "Dias na etapa", type: "number" },
						],
						rows: d.contractsPending.map((c) => ({
							company: c.company.name,
							stage: CONTRACT_STAGE_META[c.stage]?.label ?? c.stage,
							owner: c.owner?.name ?? "",
							days: c.daysInStage,
						})),
					})}
				>
					<SimpleList
						items={d.contractsPending}
						empty="Nenhum contrato pendente"
						render={(c) => (
							<div key={c.id} className="py-2 text-sm flex justify-between items-center gap-2">
								<Link to={`/contratos?id=${c.id}`} className="hover:underline font-semibold truncate">
									{c.company.name}
								</Link>
								<span className="whitespace-nowrap text-xs">
									{CONTRACT_STAGE_META[c.stage]?.label ?? c.stage} ·{" "}
									<span className={c.daysInStage > 10 ? "text-red-600 font-semibold" : ""}>{c.daysInStage} dias</span>
								</span>
							</div>
						)}
					/>
				</Card>
				<Card
					title="Previsão de fechamento adiada 2 vezes ou mais"
					exportRows={() => ({
						columns: [
							...DEAL_COLUMNS,
							{ key: "times", label: "Adiamentos", type: "number" },
							{ key: "month", label: "Mês previsto" },
							{ key: "link", label: "Link" },
						],
						rows: d.postponed.map((deal) => ({
							...dealRow(deal),
							times: deal.expectedMonthChanges,
							month: formatMonth(deal.expectedMonth),
						})),
					})}
				>
					<SimpleList
						items={d.postponed}
						empty="Nenhum negócio com previsão adiada"
						render={(deal) => (
							<div key={deal.id} className="py-2 text-sm flex justify-between items-center gap-2">
								<div className="flex items-center gap-2 min-w-0">
									{deal.owner && <UserAvatar user={deal.owner} size={20} />}
									<DealLink deal={deal} />
								</div>
								<Typography variant="caption" className="whitespace-nowrap">
									{deal.expectedMonthChanges}x · agora {formatMonth(deal.expectedMonth)}
								</Typography>
							</div>
						)}
					/>
				</Card>
			</div>
		</div>
	);
}

// ---------------------------------------------------------------- Diretoria

/** Cascata do pipeline no mês: início + entradas - ganhos - perdas - adiamentos = fim. */
function CascadeCard() {
	const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
	const { data } = useGetCascadeQuery({ month });
	const c = data?.data;
	const steps = c
		? [
				{ label: "Início do mês", value: c.start, sign: "", color: "#64748b" },
				{ label: "Entraram", value: c.entered, sign: "+", color: "#0ea5e9" },
				{ label: "Ganhos", value: c.won, sign: "−", color: "#16a34a", drill: { status: "WON", label: "Ganhos" } },
				{
					label: "Perdidos",
					value: c.lost,
					sign: "−",
					color: "#dc2626",
					drill: { status: "DECLINED", label: "Declinados" },
				},
				{ label: "Adiados", value: c.postponed, sign: "−", color: "#f59e0b" },
				{ label: "Fim do mês", value: c.end, sign: "=", color: "#334155" },
			]
		: [];
	const max = Math.max(1, ...steps.map((s) => s.value.amount));
	return (
		<Card
			title="Cascata do pipeline no mês"
			exportRows={() => ({
				columns: [
					{ key: "label", label: "Passo" },
					{ key: "count", label: "Negócios", type: "number" },
					{ key: "amount", label: "Valor", type: "currency" },
				],
				rows: steps.map((st) => ({ label: `${st.sign} ${st.label}`.trim(), ...st.value })),
			})}
			action={
				<TextField
					type="month"
					size="small"
					value={month}
					onChange={(e) => setMonth(e.target.value)}
					className="w-40"
				/>
			}
		>
			{!c ? (
				<LoadingContent />
			) : (
				<>
					<div className="flex flex-col gap-2">
						{steps.map((s) => (
							<div key={s.label} className="grid grid-cols-[120px_1fr_auto] items-center gap-3 text-sm">
								<span>
									{s.sign} {s.label}
								</span>
								<div className="h-5 rounded bg-gray-500/10 overflow-hidden">
									<div
										className="h-full rounded"
										style={{ width: `${(s.value.amount / max) * 100}%`, background: s.color }}
									/>
								</div>
								<span className="whitespace-nowrap text-right">
									{s.drill ? <Drill to={s.drill}>{s.value.count}</Drill> : s.value.count} ·{" "}
									{formatCompactCurrency(s.value.amount)}
								</span>
							</div>
						))}
					</div>
					<Typography variant="body2" color="text.secondary">
						Taxa de adiamento: <b>{formatPercent(c.postponementRate)}</b> dos {c.expectedInMonth} negócios previstos
						para o mês tiveram a previsão empurrada para frente.
					</Typography>
				</>
			)}
		</Card>
	);
}

function DirectorView() {
	const [year, setYear] = useState(new Date().getFullYear());
	const { data, isLoading } = useGetDirectorDashboardQuery({ year });
	const d = data?.data;
	if (isLoading || !d) return <LoadingContent />;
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
			<div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
				<Stat
					label={`Ganho em ${d.year} (R$)`}
					value={formatCurrency(d.totals.wonYear)}
					hint={
						<div className="flex flex-col gap-0.5">
							{d.totals.goalYear > 0 && <span>Meta {formatCurrency(d.totals.goalYear)}</span>}
							<Progress value={d.totals.wonYear} goal={d.totals.goalYear} />
							<YearDelta
								current={d.totals.wonYear}
								previous={d.totals.wonPrevYtd}
								money
								label={`${d.year - 1} no mesmo período`}
							/>
						</div>
					}
				/>
				<Stat
					label={`Ganho em ${formatMonth(d.month)} (R$)`}
					value={formatCurrency(d.totals.wonMonth)}
					hint={
						<div className="flex flex-col gap-0.5">
							{d.totals.goalMonth > 0 && <span>Meta {formatCurrency(d.totals.goalMonth)}</span>}
							<Progress value={d.totals.wonMonth} goal={d.totals.goalMonth} />
							<YearDelta
								current={d.totals.wonMonth}
								previous={d.totals.wonPrevMonth}
								money
								label={`mesmo mês de ${d.year - 1}`}
							/>
						</div>
					}
				/>
				<Stat
					label={`Negócios ganhos em ${d.year}`}
					value={
						d.totals.goalCountYear ? `${d.totals.wonCountYear} de ${d.totals.goalCountYear}` : d.totals.wonCountYear
					}
					hint={
						<div className="flex flex-col gap-0.5">
							{d.totals.goalCountYear > 0 && <Progress value={d.totals.wonCountYear} goal={d.totals.goalCountYear} />}
							<YearDelta
								current={d.totals.wonCountYear}
								previous={d.totals.wonCountPrevYtd}
								label={`${d.year - 1} no mesmo período`}
							/>
							<span>Novos negócios no ano: {d.totals.createdYtd}</span>
							<YearDelta
								current={d.totals.createdYtd}
								previous={d.totals.createdPrevYtd}
								label={`${d.year - 1} no mesmo período`}
							/>
						</div>
					}
				/>
				<Stat
					label="Pipeline em andamento (R$)"
					value={formatCurrency(d.totals.pipeline)}
					hint={`Ponderado: ${formatCurrency(d.totals.weightedPipeline)}${d.probabilities.usesDefaults ? " (chance genérica)" : ""}`}
				/>
			</div>
			<ProbabilityNotice info={d.probabilities} />
			<GoalChartCard months={d.months} year={d.year} />
			<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
				<Card title="Dinheiro em cada etapa (e quanto está parado)">
					<StageMoneyTable stages={d.byStage} probabilities={d.probabilities} />
				</Card>
				<Card title={`Reuniões em ${d.year} (até hoje)`}>
					<MeetingsSummary stats={d.meetings} previous={d.meetingsPrev} />
				</Card>
			</div>
			<CascadeCard />
			<Card
				title="Por linha de serviço"
				exportRows={() => ({
					columns: [
						{ key: "line", label: "Linha" },
						{ key: "goalMonth", label: "Meta mês", type: "currency" },
						{ key: "wonMonth", label: "Ganho mês", type: "currency" },
						{ key: "forecastMonth", label: "Previsto mês", type: "currency" },
						{ key: "goalYear", label: "Meta ano", type: "currency" },
						{ key: "wonYear", label: "Ganho ano", type: "currency" },
						{ key: "goalCountYear", label: "Meta ano (negócios)", type: "number" },
						{ key: "wonCountYear", label: "Ganhos ano (negócios)", type: "number" },
						{ key: "reach", label: "Atingimento ano", type: "percent" },
						{ key: "pipeline", label: "Pipeline", type: "currency" },
					],
					rows: d.byLine.map((l) => ({ ...l, reach: l.goalYear ? l.wonYear / l.goalYear : null })),
				})}
			>
				<TableContainer>
					<Table size="small">
						<TableHead>
							<TableRow>
								<TableCell>Linha</TableCell>
								<TableCell align="right">Meta mês</TableCell>
								<TableCell align="right">Ganho mês</TableCell>
								<TableCell align="right">Previsto mês</TableCell>
								<TableCell align="right">Meta ano</TableCell>
								<TableCell align="right">Ganho ano</TableCell>
								<TableCell>Atingimento ano</TableCell>
								<TableCell align="right">Negócios (ganhos/meta)</TableCell>
								<TableCell align="right">Pipeline</TableCell>
							</TableRow>
						</TableHead>
						<TableBody>
							{d.byLine.map((l) => (
								<TableRow key={l.line}>
									<TableCell>{l.line}</TableCell>
									<TableCell align="right">{formatCompactCurrency(l.goalMonth)}</TableCell>
									<TableCell align="right">{formatCompactCurrency(l.wonMonth)}</TableCell>
									<TableCell align="right">{formatCompactCurrency(l.forecastMonth)}</TableCell>
									<TableCell align="right">{formatCompactCurrency(l.goalYear)}</TableCell>
									<TableCell align="right">{formatCompactCurrency(l.wonYear)}</TableCell>
									<TableCell>
										<Progress value={l.wonYear} goal={l.goalYear} />
									</TableCell>
									<TableCell align="right">
										{l.wonCountYear}
										{l.goalCountYear > 0 && <span className="opacity-60"> / {l.goalCountYear}</span>}
									</TableCell>
									<TableCell align="right">{formatCompactCurrency(l.pipeline)}</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</TableContainer>
			</Card>
			<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
				<Card
					title="Ranking de vendas no ano"
					exportRows={() => ({
						columns: [
							{ key: "name", label: "Executivo" },
							{ key: "count", label: "Vendas", type: "number" },
							{ key: "amount", label: "Valor", type: "currency" },
						],
						rows: d.ranking.map((r) => ({ name: r.user?.name ?? "Sem responsável", count: r.count, amount: r.amount })),
					})}
				>
					<SimpleList
						items={d.ranking}
						empty="Nenhuma venda no ano"
						render={(r) => (
							<div key={r.user?.id ?? "none"} className="py-2 text-sm flex justify-between items-center gap-2">
								<div className="flex items-center gap-2">
									{r.user && <UserAvatar user={r.user} size={22} />}
									{r.user?.name ?? "Sem responsável"}
								</div>
								<span>
									{formatCurrency(r.amount)} <span className="opacity-60">({r.count})</span>
								</span>
							</div>
						)}
					/>
				</Card>
				<Card
					title="Motivos de declínio no ano"
					exportRows={() => ({
						columns: [
							{ key: "reason", label: "Motivo" },
							{ key: "count", label: "Negócios", type: "number" },
							{ key: "amount", label: "Valor", type: "currency" },
						],
						rows: d.declineReasons.map((r) => ({
							reason: r.reason ? DECLINE_LABELS[r.reason] : "Não informado",
							count: r.count,
							amount: r.amount,
						})),
					})}
				>
					<SimpleList
						items={d.declineReasons}
						empty="Nenhum negócio declinado"
						render={(r) => (
							<div key={r.reason ?? "none"} className="py-2 text-sm flex justify-between items-center gap-2">
								<span>{r.reason ? DECLINE_LABELS[r.reason] : "Não informado"}</span>
								<span>
									{r.count} <span className="opacity-60">({formatCompactCurrency(r.amount)})</span>
								</span>
							</div>
						)}
					/>
				</Card>
			</div>
		</div>
	);
}

// ---------------------------------------------------------------- Gráficos do gestor

type Measure = "count" | "amount" | "weighted";
const PIPELINE_MEASURES: { value: Measure; label: string }[] = [
	{ value: "amount", label: "Valor" },
	{ value: "weighted", label: "Ponderado" },
	{ value: "count", label: "Quantidade" },
];

/** Pipeline em andamento por etapa, com a medida e o tipo de gráfico à escolha. */
function PipelineCard({ funnel, ownerId }: { funnel: ManagerDashboard["funnel"]; ownerId?: string }) {
	const [prefs, setPrefs] = usePersistentState<{ chart: ViewChart; measure: Measure }>("comercial.dashboard.pipeline", {
		chart: "funnel",
		measure: "amount",
	});
	const format = (v: number) => (prefs.measure === "count" ? String(v) : formatCompactCurrency(v));
	const groups = funnel.map((f) => ({
		key: f.stage,
		label: STAGE_META[f.stage].label,
		value: prefs.measure === "count" ? f.count : prefs.measure === "amount" ? f.amount : f.weighted,
		count: f.count,
	}));
	const drill = (stage: string) => {
		const params = new URLSearchParams({ stage, status: "OPEN", label: STAGE_META[stage as DealStage]?.label ?? "" });
		if (ownerId) params.set("ownerId", ownerId);
		window.location.assign(`/negocios?${params}`);
	};
	return (
		<Card
			title="Pipeline em andamento por etapa"
			exportRows={() => ({
				columns: [
					{ key: "stage", label: "Etapa" },
					{ key: "count", label: "Negócios", type: "number" },
					{ key: "amount", label: "Valor", type: "currency" },
					{ key: "probability", label: "Chance da etapa", type: "percent" },
					{ key: "weighted", label: "Valor ponderado", type: "currency" },
				],
				rows: funnel.map((f) => ({ ...f, stage: STAGE_META[f.stage].label, probability: f.probability / 100 })),
			})}
			action={
				<TextField
					select
					size="small"
					value={prefs.measure}
					onChange={(e) => setPrefs({ ...prefs, measure: e.target.value as Measure })}
					className="w-36"
					aria-label="Medida"
				>
					{PIPELINE_MEASURES.map((m) => (
						<MenuItem key={m.value} value={m.value}>
							{m.label}
						</MenuItem>
					))}
				</TextField>
			}
		>
			<ChartTypePicker
				value={prefs.chart}
				onChange={(chart) => setPrefs({ ...prefs, chart })}
				options={["funnel", "bars", "hbars", "pie", "donut", "table"]}
			/>
			<ChartView
				groups={groups}
				chart={prefs.chart}
				additive
				format={format}
				formatAxis={(v) => (prefs.measure === "count" ? String(v) : formatCompactCurrency(v))}
				groupBy="stage"
				groupLabel="Etapa"
				valueLabel={PIPELINE_MEASURES.find((m) => m.value === prefs.measure)?.label}
				height={280}
				onDrill={drill}
			/>
		</Card>
	);
}

/** Funil de conversão do período: dos negócios criados, quantos chegaram a cada etapa e quantos viraram venda. */
function ConversionFunnelCard({ conversion, days }: { conversion: ManagerDashboard["conversion"]; days: number }) {
	const [chart, setChart] = usePersistentState<ViewChart>("comercial.dashboard.conversionChart", "funnel");
	const last = conversion[conversion.length - 1];
	const groups = [
		...conversion.map((c) => ({ key: c.stage, label: STAGE_META[c.stage].label, value: c.reached, count: c.reached })),
		{ key: "WON", label: "Ganho", value: last?.advanced ?? 0, count: last?.advanced ?? 0 },
	];
	const first = groups[0]?.value ?? 0;
	return (
		<Card
			title={`Funil de conversão (criados nos últimos ${days} dias)`}
			exportRows={() => ({
				columns: [
					{ key: "label", label: "Etapa" },
					{ key: "value", label: "Chegaram", type: "number" },
					{ key: "fromStart", label: "Do total que entrou", type: "percent" },
					{ key: "fromPrev", label: "Da etapa anterior", type: "percent" },
				],
				rows: groups.map((g, i) => ({
					label: g.label,
					value: g.value,
					fromStart: first ? g.value / first : null,
					fromPrev: i > 0 && groups[i - 1].value ? g.value / groups[i - 1].value : null,
				})),
			})}
		>
			<ChartTypePicker value={chart} onChange={setChart} options={["funnel", "bars", "hbars", "line", "table"]} />
			{first === 0 ? (
				<EmptyState compact title="Nenhum negócio criado no período" />
			) : (
				<ChartView
					groups={groups}
					chart={chart}
					additive
					format={(v) => `${v} (${Math.round((v / first) * 100)}%)`}
					formatAxis={(v) => String(v)}
					groupBy="stage"
					groupLabel="Etapa"
					valueLabel="Negócios"
					showRates
					height={280}
				/>
			)}
		</Card>
	);
}

/**
 * Onde o negócio trava: por etapa, quantos avançam, quanto tempo ficam e quantos estão parados agora.
 * Destaca a etapa com a menor taxa de passagem e a mais lenta.
 */
function BottleneckCard({
	conversion,
	avgDays,
	funnel,
	stalled,
}: {
	conversion: ManagerDashboard["conversion"];
	avgDays: ManagerDashboard["avgDaysInStage"];
	funnel: ManagerDashboard["funnel"];
	stalled: ManagerDashboard["stalled"];
}) {
	const dark = useIsDarkMode();
	const [blue] = categoricalColors(dark);
	const rows = conversion.map((c, i) => ({
		stage: c.stage,
		next: conversion[i + 1]?.stage,
		rate: c.rate,
		reached: c.reached,
		days: avgDays.find((a) => a.stage === c.stage)?.days ?? null,
		open: funnel.find((f) => f.stage === c.stage),
		stalled: stalled.filter((s) => s.stage === c.stage).length,
	}));
	const eligible = rows.filter((r) => r.rate !== null && r.reached >= 3);
	const worst = (eligible.length ? eligible : rows.filter((r) => r.rate !== null)).reduce<(typeof rows)[number] | null>(
		(acc, r) => (acc === null || (r.rate ?? 1) < (acc.rate ?? 1) ? r : acc),
		null,
	);
	const slowest = rows.reduce<(typeof rows)[number] | null>(
		(acc, r) => (r.days !== null && (acc === null || r.days > (acc.days ?? 0)) ? r : acc),
		null,
	);
	const maxDays = Math.max(1, ...rows.map((r) => r.days ?? 0));
	const nextLabel = (r: (typeof rows)[number]) => (r.next ? STAGE_META[r.next].label : "Ganho");
	return (
		<Card
			title="Onde o negócio trava"
			exportRows={() => ({
				columns: [
					{ key: "stage", label: "Etapa" },
					{ key: "rate", label: "Avançam para a próxima", type: "percent" },
					{ key: "days", label: "Dias na etapa (média)", type: "number" },
					{ key: "open", label: "Em andamento agora", type: "number" },
					{ key: "amount", label: "Valor em andamento", type: "currency" },
					{ key: "stalled", label: "Parados além do prazo", type: "number" },
				],
				rows: rows.map((r) => ({
					stage: STAGE_META[r.stage].label,
					rate: r.rate,
					days: r.days,
					open: r.open?.count ?? 0,
					amount: r.open?.amount ?? 0,
					stalled: r.stalled,
				})),
			})}
		>
			{(worst || slowest) && (
				<div className="flex flex-col gap-1 text-sm">
					{worst && worst.rate !== null && (
						<div className="flex items-start gap-2">
							<AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" aria-hidden />
							<span>
								Maior perda: de <b>{STAGE_META[worst.stage].label}</b> para <b>{nextLabel(worst)}</b>, só{" "}
								<b>{formatPercent(worst.rate)}</b> avançam.
							</span>
						</div>
					)}
					{slowest && slowest.days !== null && (
						<div className="flex items-start gap-2">
							<AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" aria-hidden />
							<span>
								Etapa mais lenta: <b>{STAGE_META[slowest.stage].label}</b>, em média{" "}
								<b>{slowest.days.toFixed(1)} dias</b>.
							</span>
						</div>
					)}
				</div>
			)}
			<div className="overflow-x-auto">
				<div className="grid grid-cols-[minmax(120px,160px)_minmax(140px,1fr)_minmax(120px,1fr)_auto] gap-x-4 gap-y-2 items-center text-sm min-w-[560px]">
					<span className="text-xs opacity-70">Etapa</span>
					<span className="text-xs opacity-70">Avançam para a próxima</span>
					<span className="text-xs opacity-70">Dias na etapa (média)</span>
					<span className="text-xs opacity-70 text-right">Agora</span>
					{rows.map((r) => {
						const isWorst = worst?.stage === r.stage;
						return (
							<div key={r.stage} className="contents">
								<span className={isWorst ? "font-bold" : ""}>
									<StageChip stage={r.stage} />
								</span>
								<div className="flex items-center gap-2" title={`→ ${nextLabel(r)}`}>
									<div className="flex-1 h-3 rounded bg-gray-500/15 overflow-hidden">
										<div
											className="h-full rounded"
											style={{ width: `${(r.rate ?? 0) * 100}%`, background: isWorst ? "#ec4647" : blue }}
										/>
									</div>
									<span className="w-10 text-right tabular-nums">{r.rate === null ? "-" : formatPercent(r.rate)}</span>
								</div>
								<div className="flex items-center gap-2">
									<div className="flex-1 h-3 rounded bg-gray-500/15 overflow-hidden">
										<div
											className="h-full rounded"
											style={{
												width: `${((r.days ?? 0) / maxDays) * 100}%`,
												background: slowest?.stage === r.stage ? "#f2a600" : blue,
											}}
										/>
									</div>
									<span className="w-12 text-right tabular-nums">
										{r.days === null ? "-" : `${r.days.toFixed(1)} d`}
									</span>
								</div>
								<span className="text-right whitespace-nowrap text-xs">
									<Drill to={{ stage: r.stage, status: "OPEN", label: STAGE_META[r.stage].label }}>
										{r.open?.count ?? 0} em andamento
									</Drill>
									{r.stalled > 0 && <span className="text-red-600 font-semibold"> · {r.stalled} parados</span>}
								</span>
							</div>
						);
					})}
				</div>
			</div>
			<Typography variant="caption" color="text.secondary">
				Taxa e tempo dos negócios criados no período escolhido; "agora" mostra os negócios em andamento hoje.
			</Typography>
		</Card>
	);
}

// ---------------------------------------------------------------- Gráficos da diretoria

/** Meta x realizado por mês: colunas (ganho + previsto empilhados e meta em linha), linhas ou tabela. */
function GoalChartCard({ months, year }: { months: DirectorDashboard["months"]; year: number }) {
	const [chart, setChart] = usePersistentState<ViewChart>("comercial.dashboard.goalChart", "bars");
	const dark = useIsDarkMode();
	const palette = categoricalColors(dark);
	const labels = months.map((m) => formatMonth(m.month).slice(0, 3));
	const fmt = (v: number | null) => (v === null ? "-" : formatCurrency(v));
	const axis = (v: number) => formatCompactCurrency(v);
	const won = { id: "won", label: "Ganho", data: months.map((m) => m.won), color: palette[5], valueFormatter: fmt };
	const forecast = {
		id: "forecast",
		label: "Previsto (ponderado)",
		data: months.map((m) => m.forecast),
		color: palette[0],
		valueFormatter: fmt,
	};
	const hasGoal = months.some((m) => m.goal > 0);
	const prev = {
		id: "prev",
		label: `Ganho em ${year - 1}`,
		data: months.map((m) => m.wonPrev),
		color: palette[3],
		valueFormatter: fmt,
	};
	const hasPrev = months.some((m) => m.wonPrev > 0);
	const goal = {
		id: "goal",
		label: "Meta",
		data: months.map((m) => m.goal),
		color: dark ? "#efefef" : "#191919",
		valueFormatter: fmt,
	};
	return (
		<Card
			title={`Meta x realizado por mês, comparado com ${year - 1}`}
			exportRows={() => ({
				columns: [
					{ key: "month", label: "Mês" },
					{ key: "goal", label: "Meta", type: "currency" },
					{ key: "won", label: "Ganho", type: "currency" },
					{ key: "forecast", label: "Previsto (ponderado)", type: "currency" },
					{ key: "reach", label: "Atingimento", type: "percent" },
					{ key: "wonPrev", label: `Ganho em ${year - 1}`, type: "currency" },
					{ key: "wonCount", label: "Negócios ganhos", type: "number" },
					{ key: "goalCount", label: "Meta (negócios)", type: "number" },
				],
				rows: months.map((m) => ({ ...m, month: formatMonth(m.month), reach: m.goal ? m.won / m.goal : null })),
			})}
			action={<ChartTypePicker value={chart} onChange={setChart} options={["bars", "line", "table"]} />}
		>
			{chart === "table" ? (
				<TableContainer>
					<Table size="small">
						<TableHead>
							<TableRow>
								<TableCell>Mês</TableCell>
								<TableCell align="right">Meta</TableCell>
								<TableCell align="right">Ganho</TableCell>
								<TableCell align="right">Previsto</TableCell>
								<TableCell>Atingimento</TableCell>
								<TableCell align="right">{year - 1}</TableCell>
								<TableCell align="right">Negócios</TableCell>
							</TableRow>
						</TableHead>
						<TableBody>
							{months.map((m) => (
								<TableRow key={m.month}>
									<TableCell>{formatMonth(m.month)}</TableCell>
									<TableCell align="right">{formatCompactCurrency(m.goal)}</TableCell>
									<TableCell align="right">{formatCompactCurrency(m.won)}</TableCell>
									<TableCell align="right">{formatCompactCurrency(m.forecast)}</TableCell>
									<TableCell>
										<Progress value={m.won} goal={m.goal} />
									</TableCell>
									<TableCell align="right">{formatCompactCurrency(m.wonPrev)}</TableCell>
									<TableCell align="right">
										{m.wonCount}
										{m.goalCount > 0 && <span className="opacity-60"> / {m.goalCount}</span>}
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</TableContainer>
			) : (
				<div className="h-72" aria-label={`Meta x realizado em ${year}`}>
					<ResponsiveChartContainer
						height={288}
						xAxis={[{ id: "months", scaleType: chart === "bars" ? "band" : "point", data: labels }]}
						yAxis={[{ id: "values", valueFormatter: axis }]}
						series={
							chart === "bars"
								? [
										{ ...won, type: "bar", stack: "done" },
										{ ...forecast, type: "bar", stack: "done" },
										...(hasGoal ? [{ ...goal, type: "line" as const, curve: "linear" as const }] : []),
										...(hasPrev ? [{ ...prev, type: "line" as const, curve: "linear" as const }] : []),
									]
								: [
										{ ...won, type: "line" },
										{ ...forecast, type: "line" },
										...(hasGoal ? [{ ...goal, type: "line" as const, curve: "linear" as const }] : []),
										...(hasPrev ? [{ ...prev, type: "line" as const, curve: "linear" as const }] : []),
									]
						}
						margin={{ left: 72, top: 48, right: 16 }}
					>
						<ChartsGrid horizontal />
						<BarPlot borderRadius={4} />
						<LinePlot />
						<MarkPlot />
						<ChartsXAxis axisId="months" />
						<ChartsYAxis axisId="values" />
						<ChartsAxisHighlight x={chart === "bars" ? "band" : "line"} />
						<ChartsLegend />
						<ChartsTooltip trigger="axis" />
					</ResponsiveChartContainer>
				</div>
			)}
		</Card>
	);
}

// ---------------------------------------------------------------- Meus gráficos

/**
 * Painel montável: cada pessoa escolhe quais visões salvas aparecem aqui (guardado no navegador)
 * e pode trocar o tipo de gráfico de cada uma. Sem escolha, mostra as visões padrão da equipe.
 */
function CustomView() {
	const { data, isLoading } = useGetSavedViewsQuery();
	const [prefs, setPrefs] = usePersistentState<{ ids: string[] | null; charts: Record<string, ViewChart> }>(
		"comercial.dashboard.custom",
		{ ids: null, charts: {} },
	);
	const [anchor, setAnchor] = useState<HTMLElement | null>(null);
	if (isLoading) return <LoadingContent />;
	const views = data?.data ?? [];
	const ids = prefs.ids ?? views.filter((v) => v.pinned).map((v) => v.id);
	const shown = ids.map((id) => views.find((v) => v.id === id)).filter((v) => !!v);
	const available = views.filter((v) => !ids.includes(v.id));
	return (
		<div className="flex flex-col gap-4">
			<div className="flex justify-between items-center gap-2 flex-wrap">
				<Typography variant="body2" color="text.secondary">
					Monte o seu painel com as visões salvas. Troque o tipo de gráfico em cada cartão e exporte para Excel, imagem
					ou PDF.
				</Typography>
				<div className="flex gap-2">
					<Button component={Link} to="/visoes" size="small">
						Criar visão
					</Button>
					<Button
						size="small"
						variant="contained"
						startIcon={<Plus size={16} />}
						onClick={(e) => setAnchor(e.currentTarget)}
						disabled={!available.length}
					>
						Adicionar gráfico
					</Button>
					<Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
						{available.map((v) => (
							<MenuItem
								key={v.id}
								onClick={() => {
									setPrefs({ ...prefs, ids: [...ids, v.id] });
									setAnchor(null);
								}}
							>
								{v.name}
								<span className="ml-2 text-xs opacity-60">{v.owner.name}</span>
							</MenuItem>
						))}
					</Menu>
				</div>
			</div>
			{shown.length === 0 ? (
				<EmptyState
					title="Nenhum gráfico no seu painel"
					description={
						views.length
							? "Use Adicionar gráfico para escolher entre as visões salvas."
							: "Crie uma visão em Visões (há modelos prontos, como Onde o negócio trava) e salve para trazê-la para cá."
					}
				/>
			) : (
				<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
					{shown.map((v) => (
						<SavedViewCard
							key={v.id}
							view={v}
							chart={prefs.charts[v.id]}
							onChartChange={(chart) => setPrefs({ ...prefs, charts: { ...prefs.charts, [v.id]: chart } })}
							onRemove={() => setPrefs({ ...prefs, ids: ids.filter((id) => id !== v.id) })}
						/>
					))}
				</div>
			)}
		</div>
	);
}

export function DashboardPage() {
	const { user, isManager } = useAuth();
	const [view, setView] = usePersistentState<View>("comercial.dashboard.view", "seller");
	const [userId, setUserId] = useState("");
	const { data: users } = useGetUsersQuery(undefined, { skip: !isManager });
	const current: View = isManager || ["custom", "clients", "services", "cycle"].includes(view) ? view : "seller";

	return (
		<PageSimple
			header={
				<PageHeader>
					<PageTitle
						title="Painéis"
						icon={<LayoutDashboard size={18} />}
						subInfo={user ? `Olá, ${user.name.split(" ")[0]}` : undefined}
					/>
					{isManager &&
						(current === "seller" || current === "manager" || current === "services" || current === "cycle") && (
							<TextField
								select
								size="small"
								label="Executivo"
								value={userId}
								onChange={(e) => setUserId(e.target.value)}
								className="w-52"
							>
								<MenuItem value="">{current === "seller" ? "Eu" : "Todos"}</MenuItem>
								{(users?.data ?? [])
									.filter((u) => u.active)
									.map((u) => (
										<MenuItem key={u.id} value={u.id}>
											{u.name}
										</MenuItem>
									))}
							</TextField>
						)}
				</PageHeader>
			}
			content={
				<div className="flex flex-col gap-4">
					<Tabs value={current} onChange={(_e, v: View) => setView(v)} variant="scrollable" allowScrollButtonsMobile>
						<Tab value="seller" label="Vendedor" />
						{isManager && <Tab value="manager" label="Gestor" />}
						{isManager && <Tab value="director" label="Diretoria" />}
						<Tab value="services" label="Serviços" />
						<Tab value="cycle" label="Ciclo de venda" />
						<Tab value="clients" label="Clientes" />
						<Tab value="custom" label="Meus gráficos" />
					</Tabs>
					{current === "seller" && <SellerView userId={userId || undefined} />}
					{current === "manager" && <ManagerView ownerId={userId || undefined} />}
					{current === "director" && <DirectorView />}
					{current === "services" && <ServicesView ownerId={userId || undefined} />}
					{current === "cycle" && <CycleView ownerId={userId || undefined} />}
					{current === "clients" && <ClientsView />}
					{current === "custom" && <CustomView />}
				</div>
			}
		/>
	);
}
