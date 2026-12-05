import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { EmptyState } from "@/components/ui/EmptyState";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { StageChip, formatMonth } from "@/features/deals/components";
import { DECLINE_LABELS, STAGE_META } from "@/features/deals/constants";
import { useAuth } from "@/hooks/useAuth";
import { usePersistentState } from "@/hooks/usePersistentState";
import {
	useGetDirectorDashboardQuery,
	useGetManagerDashboardQuery,
	useGetSellerDashboardQuery,
	useGetUsersQuery,
} from "@/store/api/endpoints";
import { formatCompactCurrency, formatCurrency, formatPercent, formatShortDate } from "@/utils/formatters";
import LinearProgress from "@mui/material/LinearProgress";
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
import { ChevronLeft, ChevronRight, LayoutDashboard } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { Link } from "react-router";

type View = "seller" | "manager" | "director";

function Card({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
	return (
		<Paper variant="outlined" className="p-4 flex flex-col gap-3">
			<div className="flex items-center justify-between gap-2">
				<Typography variant="subtitle2" className="font-bold">
					{title}
				</Typography>
				{action}
			</div>
			{children}
		</Paper>
	);
}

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
	const { data, isLoading } = useGetSellerDashboardQuery({ userId });
	const d = data?.data;
	if (isLoading || !d) return <LoadingContent />;
	return (
		<div className="flex flex-col gap-4">
			<div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
				<Stat
					label={`Ganho em ${formatMonth(d.month)}`}
					value={formatCurrency(d.won)}
					hint={d.goal > 0 ? <Progress value={d.won} goal={d.goal} /> : "Sem meta cadastrada"}
				/>
				<Stat label="Meta do mês" value={formatCurrency(d.goal)} />
				<Stat
					label="Previsão do mês"
					value={formatCurrency(d.forecast)}
					hint={`${d.forecastCount} negócio(s) com fechamento previsto`}
				/>
				<Stat label="Em aberto" value={formatCurrency(d.openAmount)} hint={`${d.openCount} negócio(s)`} />
			</div>
			<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
				<Card title={`Tarefas atrasadas (${d.tasks.overdue.length})`}>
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
				<Card title="Negócios sem contato há mais de 7 dias">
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
	const maxAmount = Math.max(1, ...d.funnel.map((f) => f.amount));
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
				<Stat label="Negócios criados no período" value={d.cohort.created} />
				<Stat label="Ganhos" value={d.cohort.won} />
				<Stat label="Declinados" value={d.cohort.declined} />
			</div>
			<Card title="Funil (negócios em andamento)">
				<div className="flex flex-col gap-2">
					{d.funnel.map((f) => (
						<div key={f.stage} className="grid grid-cols-[150px_1fr_auto] items-center gap-3 text-sm">
							<span>{STAGE_META[f.stage].label}</span>
							<div className="h-6 rounded bg-gray-500/10 overflow-hidden">
								<div
									className="h-full rounded"
									style={{ width: `${(f.amount / maxAmount) * 100}%`, background: STAGE_META[f.stage].color }}
								/>
							</div>
							<span className="whitespace-nowrap text-right">
								{f.count} · {formatCompactCurrency(f.amount)}{" "}
								<span className="opacity-60">
									(pond. {f.probability}%: {formatCompactCurrency(f.weighted)})
								</span>
							</span>
						</div>
					))}
				</div>
			</Card>
			<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
				<Card title="Conversão entre etapas">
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
				<Card title="Atividade por executivo">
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
				<Card title="Parados há muito tempo na etapa">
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
				<Card title="Previsão de fechamento adiada 2 vezes ou mais">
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

function DirectorView() {
	const [year, setYear] = useState(new Date().getFullYear());
	const { data, isLoading } = useGetDirectorDashboardQuery({ year });
	const d = data?.data;
	if (isLoading || !d) return <LoadingContent />;
	const maxMonth = Math.max(1, ...d.months.map((m) => Math.max(m.goal, m.won + m.forecast)));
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
					label="Ganho no ano"
					value={formatCompactCurrency(d.totals.wonYear)}
					hint={<Progress value={d.totals.wonYear} goal={d.totals.goalYear} />}
				/>
				<Stat
					label={`Ganho em ${formatMonth(d.month)}`}
					value={formatCompactCurrency(d.totals.wonMonth)}
					hint={<Progress value={d.totals.wonMonth} goal={d.totals.goalMonth} />}
				/>
				<Stat label="Pipeline em aberto" value={formatCompactCurrency(d.totals.pipeline)} />
				<Stat label="Pipeline ponderado" value={formatCompactCurrency(d.totals.weightedPipeline)} />
			</div>
			<Card
				title="Meta x realizado por mês"
				action={
					<div className="flex gap-3 text-xs opacity-80">
						<span className="flex items-center gap-1">
							<span className="w-3 h-3 rounded-sm bg-[#2E7D32]" /> Ganho
						</span>
						<span className="flex items-center gap-1">
							<span className="w-3 h-3 rounded-sm bg-[#2E7D32]/35" /> Previsto
						</span>
						<span className="flex items-center gap-1">
							<span className="w-3 h-0.5 bg-current" /> Meta
						</span>
					</div>
				}
			>
				<div className="grid grid-cols-12 gap-2 items-end h-48">
					{d.months.map((m) => (
						<div key={m.month} className="flex flex-col items-center gap-1 h-full justify-end">
							<div
								className="relative w-full flex flex-col justify-end h-full"
								title={`Meta ${formatCurrency(m.goal)} · Ganho ${formatCurrency(m.won)} · Previsto ${formatCurrency(m.forecast)}`}
							>
								{m.goal > 0 && (
									<div
										className="absolute left-0 right-0 border-t-2"
										style={{ bottom: `${(m.goal / maxMonth) * 100}%` }}
									/>
								)}
								<div
									className="w-full rounded-t bg-[#2E7D32]/35"
									style={{ height: `${(m.forecast / maxMonth) * 100}%` }}
								/>
								<div className="w-full bg-[#2E7D32]" style={{ height: `${(m.won / maxMonth) * 100}%` }} />
							</div>
							<Typography variant="caption">{formatMonth(m.month).slice(0, 3)}</Typography>
						</div>
					))}
				</div>
			</Card>
			<Card title="Por linha de serviço">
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
									<TableCell align="right">{formatCompactCurrency(l.pipeline)}</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</TableContainer>
			</Card>
			<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
				<Card title="Ranking de vendas no ano">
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
				<Card title="Motivos de declínio no ano">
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

export function DashboardPage() {
	const { user, isManager } = useAuth();
	const [view, setView] = usePersistentState<View>("comercial.dashboard.view", "seller");
	const [userId, setUserId] = useState("");
	const { data: users } = useGetUsersQuery(undefined, { skip: !isManager });
	const current: View = isManager ? view : "seller";

	return (
		<PageSimple
			header={
				<PageHeader>
					<PageTitle
						title="Painéis"
						icon={<LayoutDashboard size={18} />}
						subInfo={user ? `Olá, ${user.name.split(" ")[0]}` : undefined}
					/>
					{isManager && current !== "director" && (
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
					{isManager && (
						<Tabs value={current} onChange={(_e, v: View) => setView(v)}>
							<Tab value="seller" label="Vendedor" />
							<Tab value="manager" label="Gestor" />
							<Tab value="director" label="Diretoria" />
						</Tabs>
					)}
					{current === "seller" && <SellerView userId={userId || undefined} />}
					{current === "manager" && <ManagerView ownerId={userId || undefined} />}
					{current === "director" && <DirectorView />}
				</div>
			}
		/>
	);
}
