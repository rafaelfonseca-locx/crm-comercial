import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { EmptyState } from "@/components/ui/EmptyState";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { SavedViewCard } from "@/features/charts/ViewPanel";
import { CONTRACT_STAGE_META } from "@/features/contracts/constants";
import { ClientsView } from "@/features/dashboard/ClientsView";
import { CycleView } from "@/features/dashboard/CycleView";
import { ForecastSimulator } from "@/features/dashboard/ForecastSimulator";
import { GoalVsActual } from "@/features/dashboard/GoalVsActual";
import { MeetingsCard } from "@/features/dashboard/MeetingsCard";
import { ServicesView } from "@/features/dashboard/ServicesView";
import { ArrivalsBlock, YearDelta } from "@/features/dashboard/blocks";
import { ActivityCard, FunnelCard, PipelineStagesCard, StalledCard } from "@/features/dashboard/manager";
import { MonthPicker, PeriodPicker, periodLabel, recentMonths } from "@/features/dashboard/period";
import {
	BarList,
	Card,
	DEAL_COLUMNS,
	DealLink,
	Drill,
	Progress,
	SimpleList,
	Stat,
	dealRow,
} from "@/features/dashboard/ui";
import { formatMonth } from "@/features/deals/components";
import { DECLINE_LABELS } from "@/features/deals/constants";
import { useAuth } from "@/hooks/useAuth";
import { usePersistentState } from "@/hooks/usePersistentState";
import {
	useGetDirectorDashboardQuery,
	useGetManagerDashboardQuery,
	useGetSellerDashboardQuery,
	useGetServicesQuery,
	useGetUsersQuery,
} from "@/store/api/endpoints";
import { useGetCascadeQuery, useGetSavedViewsQuery } from "@/store/api/growthApi";
import type { ProbabilitySummary, StageMoney, ViewChart } from "@/store/api/types";
import { formatCompactCurrency, formatCurrency, formatPercent, formatShortDate } from "@/utils/formatters";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { ChevronLeft, ChevronRight, LayoutDashboard, Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

type View = "seller" | "manager" | "director" | "services" | "cycle" | "clients" | "custom";

// ---------------------------------------------------------------- Vendedor

function SellerView({ userId, serviceId }: { userId?: string; serviceId?: number }) {
	const { user } = useAuth();
	const [month, setMonth] = useState(recentMonths(1)[0]);
	const { data, isLoading } = useGetSellerDashboardQuery({ userId, month, serviceId });
	const d = data?.data;
	if (isLoading || !d) return <LoadingContent />;
	const ownerId = userId ?? user?.id;
	const stalledAmount = d.byStage.reduce((a, s) => a + s.stalledAmount, 0);
	return (
		<div className="flex flex-col gap-4">
			<div className="flex justify-end">
				<MonthPicker value={month} onChange={setMonth} />
			</div>
			<div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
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
					label="Em andamento (R$)"
					value={formatCurrency(d.openAmount)}
					hint={
						<div className="flex flex-col gap-0.5">
							<span>{d.openCount} negócio(s)</span>
							{stalledAmount > 0 && (
								<span className="text-red-600 dark:text-red-400">
									{formatCurrency(stalledAmount)} parado além do prazo
								</span>
							)}
						</div>
					}
				/>
			</div>
			<PipelineStagesCard stages={d.byStage} ownerId={ownerId} title="Meu pipeline por etapa" />
			<MeetingsCard
				period={`month:${d.month}`}
				label={`em ${formatMonth(d.month)}`}
				ownerId={ownerId}
				serviceId={serviceId}
				showUsers={false}
			/>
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
			<Card title="Chegada de leads por canal">
				<ArrivalsBlock ownerId={ownerId} serviceId={serviceId} />
			</Card>
			<SimulatorCard stages={d.byStage} probabilities={d.probabilities} goal={d.goal} />
		</div>
	);
}

// ---------------------------------------------------------------- Gestor

function ManagerView({
	ownerId,
	serviceId,
	onOpenCycle,
}: { ownerId?: string; serviceId?: number; onOpenCycle: () => void }) {
	const [period, setPeriod] = usePersistentState("comercial.dashboard.period", "90");
	const { data, isLoading } = useGetManagerDashboardQuery({ period, ownerId, serviceId });
	const d = data?.data;
	if (isLoading || !d) return <LoadingContent />;
	const label = periodLabel(period);
	const pipeline = d.funnel.reduce((a, s) => a + s.amount, 0);
	const pipelineCount = d.funnel.reduce((a, s) => a + s.count, 0);
	const stalledAmount = d.funnel.reduce((a, s) => a + s.stalledAmount, 0);
	return (
		<div className="flex flex-col gap-4">
			<div className="flex justify-between items-center gap-2 flex-wrap">
				<Typography variant="body2" color="text.secondary">
					Resultado dos negócios criados {label}, comparado com o mesmo período do ano anterior.
				</Typography>
				<PeriodPicker value={period} onChange={setPeriod} />
			</div>
			<div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
				<Stat
					label="Negócios criados"
					value={formatCurrency(d.cohort.createdAmount)}
					hint={
						<div className="flex flex-col gap-0.5">
							<span>{d.cohort.created} negócio(s)</span>
							<YearDelta current={d.cohort.created} previous={d.cohortPrev.created} />
						</div>
					}
				/>
				<Stat
					label="Ganhos"
					value={<Drill to={{ status: "WON", ownerId, label: "Ganhos" }}>{formatCurrency(d.cohort.wonAmount)}</Drill>}
					hint={
						<div className="flex flex-col gap-0.5">
							<span>{d.cohort.won} negócio(s)</span>
							<YearDelta current={d.cohort.wonAmount} previous={d.cohortPrev.wonAmount} money />
						</div>
					}
				/>
				<Stat
					label="Declinados"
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
				<Stat
					label="Pipeline em andamento hoje"
					value={<Drill to={{ status: "OPEN", ownerId, label: "Em andamento" }}>{formatCurrency(pipeline)}</Drill>}
					hint={
						<div className="flex flex-col gap-0.5">
							<span>{pipelineCount} negócio(s)</span>
							{stalledAmount > 0 && (
								<span className="text-red-600 dark:text-red-400">
									{formatCurrency(stalledAmount)} parado além do prazo
								</span>
							)}
						</div>
					}
				/>
			</div>
			<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
				<PipelineStagesCard stages={d.funnel} ownerId={ownerId} />
				<StalledCard stalled={d.stalled} stages={d.funnel} ownerId={ownerId} />
			</div>
			<FunnelCard conversion={d.conversion} avgDays={d.avgDaysInStage} label={label} onOpenCycle={onOpenCycle} />
			<MeetingsCard period={period} label={label} ownerId={ownerId} serviceId={serviceId} />
			<Card title="Chegada de leads por canal">
				<ArrivalsBlock ownerId={ownerId} serviceId={serviceId} />
			</Card>
			<ActivityCard rows={d.activitiesByUser} label={label} />
			<SimulatorCard stages={d.funnel} probabilities={d.probabilities} />
			<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
				{d.contractsPending.length > 0 && (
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
				)}
				{d.postponed.length > 0 && (
					<Card
						title={`Previsão de fechamento adiada 2 vezes ou mais (${d.postponed.length})`}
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
							items={d.postponed.slice(0, 10)}
							empty="Nenhum negócio com previsão adiada"
							render={(deal) => (
								<div key={deal.id} className="py-2 text-sm flex justify-between items-center gap-2">
									<div className="flex items-center gap-2 min-w-0">
										{deal.owner && <UserAvatar user={deal.owner} size={20} />}
										<span className="truncate">
											<DealLink deal={deal} />
										</span>
									</div>
									<Typography variant="caption" className="whitespace-nowrap">
										{deal.expectedMonthChanges}x · agora {formatMonth(deal.expectedMonth)}
									</Typography>
								</div>
							)}
						/>
					</Card>
				)}
				{d.objections.length > 0 && (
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
						<BarList
							items={d.objections}
							keyOf={(o) => o.label}
							label={(o) => o.label}
							value={(o) => o.count}
							text={(o) => (
								<>
									<b>{o.count}x</b> <span className="opacity-70 text-xs">· {o.resolved} contornada(s)</span>
								</>
							)}
							empty="Nenhuma objeção registrada no período"
						/>
					</Card>
				)}
				{d.byCampaign.some((c) => c.label !== "Sem origem") && (
					<Card
						title="Origem por campanha (primeiro toque)"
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
						<BarList
							items={d.byCampaign.filter((c) => c.label !== "Sem origem").slice(0, 10)}
							keyOf={(c) => c.label}
							label={(c) => <span title={c.label}>{c.label}</span>}
							value={(c) => c.firstCreated}
							text={(c) => (
								<>
									<b>{c.firstCreated}</b>{" "}
									<span className="opacity-70 text-xs">
										· {c.firstWon} ganho(s) · {formatCompactCurrency(c.firstWonAmount)}
									</span>
								</>
							)}
							empty="Sem campanhas"
						/>
					</Card>
				)}
			</div>
		</div>
	);
}

/** Simulador recolhível: fica fechado por padrão para não competir com os números reais. */
function SimulatorCard({
	stages,
	probabilities,
	goal,
}: {
	stages: StageMoney[];
	probabilities: ProbabilitySummary;
	goal?: number;
}) {
	const [open, setOpen] = usePersistentState("comercial.dashboard.simulatorOpen", false);
	return (
		<Card
			title="Simulador: quanto dá para fechar"
			action={
				<Button size="small" onClick={() => setOpen(!open)}>
					{open ? "Esconder" : "Abrir simulador"}
				</Button>
			}
		>
			{open ? (
				<ForecastSimulator stages={stages} probabilities={probabilities} goal={goal} />
			) : (
				<Typography variant="body2" color="text.secondary">
					Mexa no valor e na chance de cada etapa para ver quanto dá para fechar e quanto falta para a meta. É uma
					simulação, não uma previsão.
				</Typography>
			)}
		</Card>
	);
}

// ---------------------------------------------------------------- Diretoria

/** Cascata do pipeline no mês: início + entradas - ganhos - perdas - adiamentos = fim. */
function CascadeCard({ serviceId }: { serviceId?: number }) {
	const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
	const { data } = useGetCascadeQuery({ month, serviceId });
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

function DirectorView({ serviceId, serviceName }: { serviceId?: number; serviceName?: string }) {
	const [year, setYear] = useState(new Date().getFullYear());
	const [month, setMonth] = useState<string>("");
	const { data, isLoading } = useGetDirectorDashboardQuery({
		year,
		month: month.startsWith(`${year}-`) ? month : undefined,
		serviceId,
	});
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
				<TextField
					select
					size="small"
					label="Mês"
					value={d.month}
					onChange={(e) => setMonth(e.target.value)}
					className="w-36 ml-2"
				>
					{d.months.map((m) => (
						<MenuItem key={m.month} value={m.month}>
							{formatMonth(m.month)}
						</MenuItem>
					))}
				</TextField>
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
					hint="Valor dos negócios em andamento"
				/>
			</div>
			<GoalVsActual serviceId={serviceId} serviceName={serviceName} />
			<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
				<Card
					title={`Por linha de serviço em ${d.year}`}
					exportRows={() => ({
						columns: [
							{ key: "line", label: "Linha" },
							{ key: "goalMonth", label: "Meta mês", type: "currency" },
							{ key: "wonMonth", label: "Ganho mês", type: "currency" },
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
					<div className="overflow-x-auto">
						<div className="grid grid-cols-[minmax(7rem,1fr)_5.5rem_minmax(8rem,1fr)_5.5rem] gap-x-3 gap-y-2.5 items-center text-sm min-w-[420px]">
							<span className="text-xs opacity-60">Linha</span>
							<span className="text-xs opacity-60 text-right">Ganho</span>
							<span className="text-xs opacity-60">Da meta do ano</span>
							<span className="text-xs opacity-60 text-right">Pipeline</span>
							{d.byLine.map((l) => (
								<div key={l.line} className="contents">
									<span className="truncate">{l.line}</span>
									<span className="text-right font-semibold tabular-nums" title={`${l.wonCountYear} negócio(s)`}>
										{formatCompactCurrency(l.wonYear)}
									</span>
									{l.goalYear > 0 ? (
										<div title={`Meta ${formatCurrency(l.goalYear)}`}>
											<Progress value={l.wonYear} goal={l.goalYear} />
										</div>
									) : (
										<span className="text-xs opacity-60">sem meta</span>
									)}
									<span className="text-right tabular-nums">{formatCompactCurrency(l.pipeline)}</span>
								</div>
							))}
						</div>
					</div>
				</Card>
				<PipelineStagesCard stages={d.byStage} />
			</div>
			<CascadeCard serviceId={serviceId} />
			<MeetingsCard period={`year:${d.year}`} label={`em ${d.year}`} serviceId={serviceId} />
			<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
				<Card
					title={`Vendas por executivo em ${d.year}`}
					exportRows={() => ({
						columns: [
							{ key: "name", label: "Executivo" },
							{ key: "count", label: "Vendas", type: "number" },
							{ key: "amount", label: "Valor", type: "currency" },
						],
						rows: d.ranking.map((r) => ({ name: r.user?.name ?? "Sem responsável", count: r.count, amount: r.amount })),
					})}
				>
					<BarList
						items={d.ranking}
						keyOf={(r) => r.user?.id ?? "none"}
						label={(r) => (
							<span className="flex items-center gap-2 min-w-0">
								{r.user && <UserAvatar user={r.user} size={20} />}
								<span className="truncate">{r.user?.name ?? "Sem responsável"}</span>
							</span>
						)}
						value={(r) => r.amount}
						text={(r) => (
							<>
								<b>{formatCompactCurrency(r.amount)}</b> <span className="opacity-60 text-xs">({r.count})</span>
							</>
						)}
						empty="Nenhuma venda no ano"
					/>
				</Card>
				<Card
					title={`Por que perdemos em ${d.year}`}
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
					<BarList
						items={d.declineReasons}
						keyOf={(r) => r.reason ?? "none"}
						label={(r) => (r.reason ? DECLINE_LABELS[r.reason] : "Não informado")}
						value={(r) => r.count}
						color={(r) => (r.reason ? "#ec4647" : "#9aa3ad")}
						text={(r) => (
							<>
								<b>{r.count}</b> <span className="opacity-60 text-xs">({formatCompactCurrency(r.amount)})</span>
							</>
						)}
						empty="Nenhum negócio declinado"
					/>
				</Card>
			</div>
		</div>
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
	const [serviceFilter, setServiceFilter] = usePersistentState<number | "">("comercial.dashboard.service", "");
	const { data: users } = useGetUsersQuery(undefined, { skip: !isManager });
	const { data: services } = useGetServicesQuery();
	const serviceId = serviceFilter || undefined;
	const serviceName = services?.data.services.find((s) => s.id === serviceId)?.name;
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
					{current !== "custom" && (
						<TextField
							select
							size="small"
							label="Serviço (filtra a página)"
							value={serviceFilter}
							onChange={(e) => setServiceFilter(e.target.value === "" ? "" : Number(e.target.value))}
							className="w-60"
						>
							<MenuItem value="">Todos os serviços</MenuItem>
							{(services?.data.services ?? [])
								.filter((s) => s.active)
								.map((s) => (
									<MenuItem key={s.id} value={s.id}>
										{s.name}
									</MenuItem>
								))}
						</TextField>
					)}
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
					{serviceName && current !== "custom" && (
						<Alert severity="info" variant="outlined" onClose={() => setServiceFilter("")}>
							Mostrando só <b>{serviceName}</b> em todos os gráficos e cartões desta página.
						</Alert>
					)}
					{current === "seller" && <SellerView userId={userId || undefined} serviceId={serviceId} />}
					{current === "manager" && (
						<ManagerView ownerId={userId || undefined} serviceId={serviceId} onOpenCycle={() => setView("cycle")} />
					)}
					{current === "director" && <DirectorView serviceId={serviceId} serviceName={serviceName} />}
					{current === "services" && (
						<ServicesView ownerId={userId || undefined} serviceId={serviceId} serviceName={serviceName} />
					)}
					{current === "cycle" && <CycleView ownerId={userId || undefined} serviceId={serviceId} />}
					{current === "clients" && <ClientsView serviceId={serviceId} />}
					{current === "custom" && <CustomView />}
				</div>
			}
		/>
	);
}
