import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { EmptyState } from "@/components/ui/EmptyState";
import { InfoTip } from "@/components/ui/InfoTip";
import { Group, Kpi, Panel } from "@/components/ui/Panel";
import { SavedViewCard } from "@/features/charts/ViewPanel";
import { ClientsSection } from "@/features/dashboard/ClientsView";
import { LeadTimeCard } from "@/features/dashboard/CycleView";
import { GoalVsActual } from "@/features/dashboard/GoalVsActual";
import { MeetingsCard } from "@/features/dashboard/MeetingsCard";
import { YearDelta } from "@/features/dashboard/blocks";
import {
	AcquisitionCard,
	ChannelConversionCard,
	ConcentrationCard,
	CoverageCard,
	EffortCard,
	ForecastCard,
	HandoffStatsCard,
	HygieneCard,
	LossesCard,
	PortfolioCard,
	RevenueRealizedCard,
	SlaCard,
} from "@/features/dashboard/insights";
import { FunnelCard, PipelineStagesCard, StalledCard } from "@/features/dashboard/manager";
import { MonthPicker, PeriodPicker, periodLabel, recentMonths } from "@/features/dashboard/period";
import { BarList, DEAL_COLUMNS, DealLink, Drill, SimpleList, dealRow } from "@/features/dashboard/ui";
import { formatMonth } from "@/features/deals/components";
import { STAGE_META } from "@/features/deals/constants";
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
import type { ViewChart } from "@/store/api/types";
import { formatCompactCurrency, formatCurrency, formatPercent, formatShortDate, formatTime } from "@/utils/formatters";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight, LayoutDashboard, Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

type View = "seller" | "manager" | "director" | "custom";

// ---------------------------------------------------------------- Vendedor: ferramenta de trabalho

function SellerView({ userId, serviceId }: { userId?: string; serviceId?: number }) {
	const { user } = useAuth();
	const [month, setMonth] = useState(recentMonths(1)[0]);
	const { data, isLoading } = useGetSellerDashboardQuery({ userId, month, serviceId });
	const d = data?.data;
	if (isLoading || !d) return <LoadingContent />;
	const ownerId = userId ?? user?.id;
	const stalledAmount = d.byStage.reduce((a, s) => a + s.stalledAmount, 0);
	const followUps = [...d.tasks.overdue, ...d.tasks.today];
	return (
		<div className="flex flex-col gap-8">
			<Group title="Meu dia" info="Reuniões de hoje, follow-ups vencidos e oportunidades sem próximo passo.">
				<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
					<Panel title={`Reuniões de hoje (${d.meetingsToday.length})`}>
						<SimpleList
							items={d.meetingsToday}
							empty="Nenhuma reunião hoje"
							render={(m) => (
								<div key={m.id} className="py-2 text-sm flex justify-between items-center gap-2">
									<div className="min-w-0">
										<DealLink deal={m.deal} />
										<div className="text-xs opacity-70 truncate">{m.title}</div>
									</div>
									<span className="text-xs whitespace-nowrap text-right">
										<b>{formatTime(m.dueAt)}</b>
										{m.noShow ? " · não compareceu" : m.completedAt ? " · feita" : ""}
										{m.meetingUrl && !m.completedAt && (
											<a
												href={m.meetingUrl}
												target="_blank"
												rel="noopener noreferrer"
												className="block hover:underline"
											>
												Entrar
											</a>
										)}
									</span>
								</div>
							)}
						/>
					</Panel>
					<Panel
						title={`Follow-ups e tarefas (${d.tasks.overdue.length} vencidos)`}
						exportRows={() => ({
							columns: [
								{ key: "title", label: "Tarefa" },
								{ key: "company", label: "Empresa" },
								{ key: "service", label: "Serviço" },
								{ key: "due", label: "Prazo" },
							],
							rows: followUps.map((t) => ({
								title: t.title,
								company: t.deal.company.name,
								service: t.deal.service.name,
								due: t.dueAt ? formatShortDate(t.dueAt) : "",
							})),
						})}
					>
						<SimpleList
							items={followUps}
							empty="Nada vencido nem para hoje"
							render={(t) => {
								const late = !!t.dueAt && new Date(t.dueAt) < new Date();
								return (
									<div key={t.id} className="py-2 text-sm flex justify-between gap-2">
										<div className="min-w-0">
											<div>{t.title}</div>
											<DealLink deal={t.deal} />
										</div>
										<Typography
											variant="caption"
											color={late ? "error" : "text.secondary"}
											className="whitespace-nowrap"
										>
											{late ? `venceu ${formatShortDate(t.dueAt)}` : "hoje"}
										</Typography>
									</div>
								);
							}}
						/>
						{d.proposalsExpiring.length > 0 && (
							<Typography variant="caption" color="warning.main">
								{d.proposalsExpiring.length} proposta(s) vencem em até 7 dias:{" "}
								{d.proposalsExpiring.map((p) => p.deal.company.name).join(", ")}
							</Typography>
						)}
					</Panel>
					<Panel
						info="Negócio sem tarefa, retorno ou reunião futura esfria. Agende o próximo passo."
						title={`Sem próximo passo (${d.noNextStep.length})`}
						exportRows={() => ({
							columns: [...DEAL_COLUMNS, { key: "link", label: "Link" }],
							rows: d.noNextStep.map(dealRow),
						})}
					>
						<SimpleList
							items={d.noNextStep.slice(0, 10)}
							empty="Todos os negócios têm uma tarefa ou reunião marcada"
							render={(deal) => (
								<div key={deal.id} className="py-2 text-sm flex justify-between items-center gap-2">
									<DealLink deal={deal} />
									<span className="text-xs whitespace-nowrap">
										{STAGE_META[deal.stage].label} · {formatCompactCurrency(deal.amount)}
									</span>
								</div>
							)}
						/>
					</Panel>
					<Panel
						title={`Parados além do prazo da etapa (${d.stalled.length})`}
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
							items={d.stalled.slice(0, 10)}
							empty="Nenhum negócio parado"
							render={(deal) => (
								<div key={deal.id} className="py-2 text-sm flex justify-between items-center gap-2">
									<DealLink deal={deal} />
									<Typography variant="caption" color="error" className="whitespace-nowrap">
										{deal.daysInStage} d em {STAGE_META[deal.stage].label} (prazo {deal.stalledLimit})
									</Typography>
								</div>
							)}
						/>
					</Panel>
				</div>
			</Group>

			<Group title="Minha performance x meta" info="Para se acompanhar sem esperar a cobrança.">
				<div className="flex justify-end">
					<MonthPicker value={month} onChange={setMonth} />
				</div>
				<div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
					<Kpi
						label={`Ganho em ${formatMonth(d.month)} (R$)`}
						value={formatCurrency(d.won)}
						progress={{ value: d.won, goal: d.goal }}
						delta={<YearDelta current={d.won} previous={d.lastYear.won} money label="mesmo mês do ano anterior" />}
						hint={d.goal > 0 ? `meta ${formatCompactCurrency(d.goal)}` : "sem meta em R$"}
					/>
					<Kpi
						label="Negócios ganhos no mês"
						value={d.goalCount > 0 ? `${d.wonCount} de ${d.goalCount}` : d.wonCount}
						progress={{ value: d.wonCount, goal: d.goalCount }}
						hint={d.goalCount > 0 ? undefined : "sem meta de quantidade"}
					/>
					<Kpi
						label={`Previsão ponderada de ${formatMonth(d.month)}`}
						value={formatCurrency(d.forecast)}
						info="Soma do valor x chance da etapa dos negócios com fechamento previsto para o mês."
						hint={
							d.goal > 0
								? `${formatPercent((d.won + d.forecast) / d.goal)} da meta com o ganho`
								: `${d.forecastCount} negócio(s)`
						}
					/>
					<Kpi
						label="Em andamento (R$)"
						value={formatCurrency(d.openAmount)}
						info="Valor dos negócios em andamento. Em vermelho, a parte parada além do prazo da etapa."
						delta={<StalledHint amount={stalledAmount} />}
						hint={`${d.openCount} negócio(s)`}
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
				<HygieneCard ownerId={ownerId} serviceId={serviceId} showOwners={false} />
			</Group>

			<Group title="Propostas, mensagens e materiais" info="Tudo dentro do CRM.">
				<Panel title="Onde encontrar">
					<div className="grid gap-3 grid-cols-1 md:grid-cols-3 text-sm">
						<div>
							<b>Modelos de proposta</b>
							<p className="opacity-80">
								No card do negócio, em Propostas › Gerar do modelo: o texto do serviço já vem com empresa e valores.
							</p>
						</div>
						<div>
							<b>Mensagens</b>
							<p className="opacity-80">
								Cadências com mensagem pronta a cada toque e a mensagem de WhatsApp sugerida pela IA no negócio.
							</p>
						</div>
						<div>
							<b>Materiais de apoio e objeções</b>
							<p className="opacity-80">
								Apresentações, cases, roteiros e respostas a objeções por serviço e etapa no{" "}
								<Link to="/playbook" className="underline">
									Playbook
								</Link>
								.
							</p>
						</div>
					</div>
				</Panel>
			</Group>
		</div>
	);
}

// ---------------------------------------------------------------- Gestor: onde atuar esta semana

function ManagerView({ ownerId, serviceId }: { ownerId?: string; serviceId?: number }) {
	const [period, setPeriod] = usePersistentState("comercial.dashboard.period", "90");
	const { data, isLoading } = useGetManagerDashboardQuery({ period, ownerId, serviceId });
	const d = data?.data;
	if (isLoading || !d) return <LoadingContent />;
	const label = periodLabel(period);
	const pipeline = d.funnel.reduce((a, s) => a + s.amount, 0);
	const pipelineCount = d.funnel.reduce((a, s) => a + s.count, 0);
	const stalledAmount = d.funnel.reduce((a, s) => a + s.stalledAmount, 0);
	return (
		<div className="flex flex-col gap-8">
			<div className="flex justify-between items-center gap-2 flex-wrap">
				<Typography variant="body2" className="inline-flex items-center gap-1.5">
					Negócios criados {label}
					<InfoTip title="Onde atuar esta semana. As variações comparam com o mesmo período do ano anterior." />
				</Typography>
				<PeriodPicker value={period} onChange={setPeriod} />
			</div>
			<div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
				<Kpi
					label="Negócios criados"
					value={formatCurrency(d.cohort.createdAmount)}
					delta={<YearDelta current={d.cohort.created} previous={d.cohortPrev.created} />}
					hint={`${d.cohort.created} negócio(s)`}
				/>
				<Kpi
					label="Ganhos"
					value={<Drill to={{ status: "WON", ownerId, label: "Ganhos" }}>{formatCurrency(d.cohort.wonAmount)}</Drill>}
					delta={<YearDelta current={d.cohort.wonAmount} previous={d.cohortPrev.wonAmount} money />}
					hint={`${d.cohort.won} negócio(s)`}
				/>
				<Kpi
					label="Declinados"
					value={
						<Drill to={{ status: "DECLINED", ownerId, label: "Declinados" }}>
							{formatCurrency(d.cohort.declinedAmount)}
						</Drill>
					}
					delta={<YearDelta current={d.cohort.declined} previous={d.cohortPrev.declined} lowerIsBetter />}
					hint={`${d.cohort.declined} negócio(s)`}
				/>
				<Kpi
					label="Pipeline em andamento hoje"
					value={<Drill to={{ status: "OPEN", ownerId, label: "Em andamento" }}>{formatCurrency(pipeline)}</Drill>}
					info="Valor dos negócios em andamento hoje. Em vermelho, a parte parada além do prazo da etapa."
					delta={<StalledHint amount={stalledAmount} />}
					hint={`${pipelineCount} negócio(s)`}
				/>
			</div>

			<Group title="1. Funil por etapa: conversão e tempo médio" info="É aqui que se vê o gargalo.">
				<FunnelCard conversion={d.conversion} avgDays={d.avgDaysInStage} label={label} />
				<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
					<PipelineStagesCard stages={d.funnel} ownerId={ownerId} />
					<StalledCard stalled={d.stalled} stages={d.funnel} ownerId={ownerId} />
				</div>
			</Group>

			<Group
				title="2. Esforço: reuniões e propostas por vendedor"
				info="Agendadas x realizadas x não compareceu, e propostas enviadas."
			>
				<EffortCard data={d} label={label} />
				<MeetingsCard period={period} label={label} ownerId={ownerId} serviceId={serviceId} />
			</Group>

			<Group
				title="3. Previsão ponderada por etapa"
				info="Compromisso, ponderado e bruto lado a lado, e não só a lista de quentes."
			>
				<ForecastCard ownerId={ownerId} serviceId={serviceId} />
			</Group>

			<Group title="4. Motivos de perda" info="Lista fechada, cruzada por produto, segmento e vendedor.">
				<LossesCard period={period} label={label} serviceId={serviceId} />
				{d.objections.length > 0 && (
					<Panel title="Objeções mais ouvidas">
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
					</Panel>
				)}
			</Group>

			<Group
				title="5. Origem dos leads e conversão por canal"
				info="Para dizer ao Marketing o que realmente gera venda."
			>
				<ChannelConversionCard data={d} label={label} />
			</Group>

			<Group
				title="6. Dados incompletos"
				info="Sem próximo passo, sem valor e parados. Se isso não é medido, o painel perde credibilidade."
			>
				<HygieneCard ownerId={ownerId} serviceId={serviceId} />
			</Group>

			<Group title="7. Tempo de resposta ao lead e até a primeira reunião">
				<SlaCard period={period} label={label} ownerId={ownerId} serviceId={serviceId} />
			</Group>
		</div>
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
		<Panel
			title="Cascata do pipeline no mês"
			info="Início do mês + entradas − ganhos − perdas − adiamentos = fim do mês. Clique na quantidade para ver os negócios."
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
					<Typography variant="body2" className="inline-flex items-center gap-1.5">
						Taxa de adiamento: <b>{formatPercent(c.postponementRate)}</b>
						<InfoTip
							title={`${formatPercent(c.postponementRate)} dos ${c.expectedInMonth} negócios previstos para o mês tiveram a previsão empurrada para frente.`}
						/>
					</Typography>
				</>
			)}
		</Panel>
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
		<div className="flex flex-col gap-8">
			<div className="flex justify-between items-center gap-2 flex-wrap">
				<Typography variant="body2" className="inline-flex items-center gap-1.5">
					Visão do ano
					<InfoTip title="Poucos números, confiáveis e comparáveis com o ano anterior." />
				</Typography>
				<div className="flex items-center gap-1">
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
			</div>

			<Group
				title="1. Receita realizada x meta e previsão de 3, 6 e 12 meses"
				info="Separando recorrente, por entrega e success fee. Success fee é potencial, não receita certa."
			>
				<div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
					<Kpi
						label={`Ganho em ${d.year} (R$)`}
						value={formatCurrency(d.totals.wonYear)}
						progress={{ value: d.totals.wonYear, goal: d.totals.goalYear }}
						delta={
							<YearDelta
								current={d.totals.wonYear}
								previous={d.totals.wonPrevYtd}
								money
								label={`${d.year - 1} no mesmo período`}
							/>
						}
						hint={d.totals.goalYear > 0 ? `meta ${formatCompactCurrency(d.totals.goalYear)}` : undefined}
					/>
					<Kpi
						label={`Ganho em ${formatMonth(d.month)} (R$)`}
						value={formatCurrency(d.totals.wonMonth)}
						progress={{ value: d.totals.wonMonth, goal: d.totals.goalMonth }}
						delta={
							<YearDelta
								current={d.totals.wonMonth}
								previous={d.totals.wonPrevMonth}
								money
								label={`mesmo mês de ${d.year - 1}`}
							/>
						}
						hint={d.totals.goalMonth > 0 ? `meta ${formatCompactCurrency(d.totals.goalMonth)}` : undefined}
					/>
					<Kpi
						label={`Negócios ganhos em ${d.year}`}
						value={
							d.totals.goalCountYear ? `${d.totals.wonCountYear} de ${d.totals.goalCountYear}` : d.totals.wonCountYear
						}
						progress={{ value: d.totals.wonCountYear, goal: d.totals.goalCountYear }}
						delta={
							<YearDelta
								current={d.totals.wonCountYear}
								previous={d.totals.wonCountPrevYtd}
								label={`${d.year - 1} no mesmo período`}
							/>
						}
					/>
					<Kpi
						label="Pipeline em andamento"
						value={formatCurrency(d.totals.pipeline)}
						hint={`Ponderado ${formatCurrency(d.totals.weightedPipeline)}`}
					/>
				</div>
				<RevenueRealizedCard serviceId={serviceId} />
				<GoalVsActual serviceId={serviceId} serviceName={serviceName} />
				<ForecastCard serviceId={serviceId} title="Previsão de 3, 6 e 12 meses por tipo de receita" />
			</Group>

			<Group
				title="2. Cobertura de pipeline"
				info="Pipeline qualificado dividido pela meta restante, com o peso dos principais clientes."
			>
				<CoverageCard serviceId={serviceId} />
				<CascadeCard serviceId={serviceId} />
			</Group>

			<Group title="3. Taxa de ganho, ticket médio e ciclo de venda por produto e segmento">
				<ClientsSection serviceId={serviceId} />
				<LeadTimeCard serviceId={serviceId} />
			</Group>

			<Group
				title="4. Eficiência de aquisição: custo por canal, CAC e payback"
				info="Para produtos novos: investimento acumulado x receita gerada x quanto falta vender para se pagar."
			>
				<AcquisitionCard />
			</Group>

			<Group
				title="5. Margem prevista x realizada e entrega do que foi vendido"
				info="Margem do serviço (modelo de precificação) contra a realizada, e a passagem para a operação."
			>
				<HandoffStatsCard serviceId={serviceId} />
			</Group>

			<Group title="6. Concentração de receita e retenção/expansão da base">
				<ConcentrationCard serviceId={serviceId} />
			</Group>

			<Group
				title="7. Visão por produto para a decisão de portfólio"
				info="Em qual apostar, qual escalar, qual repensar."
			>
				<PortfolioCard serviceId={serviceId} />
			</Group>

			<Group title="8. Reuniões">
				<MeetingsCard period={`year:${d.year}`} label={`em ${d.year}`} serviceId={serviceId} />
			</Group>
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
				<Typography variant="body2" className="inline-flex items-center gap-1.5">
					Meu painel
					<InfoTip title="Monte o seu painel com as visões salvas. Troque o tipo de gráfico em cada cartão e exporte para Excel, imagem ou PDF." />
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
	const known: View[] = ["seller", "manager", "director", "custom"];
	const valid = known.includes(view) ? view : "seller";
	const current: View = isManager || valid === "custom" ? valid : "seller";

	return (
		<PageSimple
			header={
				<PageHeader>
					<PageTitle
						title={`Olá, ${user?.name.split(" ")[0] ?? ""}`}
						icon={<LayoutDashboard size={18} />}
						subInfo={format(new Date(), "EEEE, d 'de' MMMM", { locale: ptBR })}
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
					{isManager && (current === "seller" || current === "manager") && (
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
						<Tab value="seller" label="Vendedor: meu dia" />
						{isManager && <Tab value="manager" label="Gestor: onde atuar" />}
						{isManager && <Tab value="director" label="Diretoria" />}
						<Tab value="custom" label="Meus gráficos" />
					</Tabs>
					{serviceName && current !== "custom" && (
						<Alert severity="info" variant="outlined" onClose={() => setServiceFilter("")}>
							Mostrando só <b>{serviceName}</b> em todos os gráficos e cartões desta página.
						</Alert>
					)}
					{current === "seller" && <SellerView userId={userId || undefined} serviceId={serviceId} />}
					{current === "manager" && <ManagerView ownerId={userId || undefined} serviceId={serviceId} />}
					{current === "director" && <DirectorView serviceId={serviceId} serviceName={serviceName} />}
					{current === "custom" && <CustomView />}
				</div>
			}
		/>
	);
}

/** Parte parada além do prazo, em vermelho; some quando não há nada parado. */
function StalledHint({ amount }: { amount: number }) {
	if (amount <= 0) return null;
	return <span className="font-semibold text-red-600 dark:text-red-400">{formatCompactCurrency(amount)} parado</span>;
}
