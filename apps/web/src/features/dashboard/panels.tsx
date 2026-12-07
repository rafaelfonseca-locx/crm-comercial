import { EmptyState } from "@/components/ui/EmptyState";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { STAGE_META } from "@/features/leads/constants";
import { HEALTH_META } from "@/features/postsale/constants";
import { useAuth } from "@/hooks/useAuth";
import type { Dashboard } from "@/store/api/@types/dashboard.types";
import { formatCurrency, formatPercent } from "@/utils/formatters";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Settings2, Target } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link } from "react-router";
import { GoalsDialog, ProbabilitiesDialog } from "./SettingsDialogs";
import { DrillNumber, HorizontalBars, Panel, relativeDelta } from "./components";

const days = (value: number | null) =>
	value === null ? "N/A" : `${value < 10 ? value.toFixed(1) : Math.round(value)} dias`;

/** Cabeçalho de tabela no padrão do Início: primeira coluna à esquerda, números à direita. */
function TableHead({ columns }: { columns: string[] }) {
	return (
		<thead>
			<tr className="text-left border-b">
				{columns.map((h, i) => (
					<Typography
						key={h}
						component="th"
						variant="caption"
						color="text.secondary"
						fontWeight={600}
						className={`py-2 ${i > 0 ? "text-right px-2" : "pr-3"}`}
					>
						{h}
					</Typography>
				))}
			</tr>
		</thead>
	);
}

function UserCell({ user }: { user: Dashboard["team"][number]["user"] }) {
	return (
		<div className="flex items-center gap-2">
			<UserAvatar user={user} size={26} tooltip={false} />
			<span className="font-medium truncate">{user.name}</span>
		</div>
	);
}

/** Indicador pequeno dentro de um painel: rótulo, número clicável e uma linha de contexto. */
function Stat({
	label,
	value,
	ids,
	hint,
	tone,
}: { label: string; value: ReactNode; ids?: number[]; hint?: ReactNode; tone?: string }) {
	return (
		<div className="min-w-0">
			<Typography variant="caption" color="text.secondary" noWrap component="div">
				{label}
			</Typography>
			<Typography className="text-xl font-bold tabular-nums leading-tight" sx={{ color: tone }}>
				{ids ? (
					<DrillNumber ids={ids} title={label}>
						{value}
					</DrillNumber>
				) : (
					value
				)}
			</Typography>
			{hint && (
				<Typography variant="caption" color="text.secondary" component="div" noWrap>
					{hint}
				</Typography>
			)}
		</div>
	);
}

/** "+12% vs. anterior" com a cor de bom/ruim. */
function DeltaHint({
	current,
	previous,
	lowerIsBetter,
	label = "vs. anterior",
}: { current: number | null; previous: number | null; lowerIsBetter?: boolean; label?: string }) {
	const delta = relativeDelta(current, previous);
	if (delta === null) return null;
	const good = lowerIsBetter ? delta <= 0 : delta >= 0;
	return (
		<span>
			<Box component="span" fontWeight={600} sx={{ color: good ? "success.main" : "error.main" }}>
				{delta >= 0 ? "+" : ""}
				{Math.round(delta * 100)}%
			</Box>{" "}
			{label}
		</span>
	);
}

function Progress({ value, target, pace }: { value: number; target: number; pace: number }) {
	if (!target) return null;
	const ratio = value / target;
	return (
		<LinearProgress
			variant="determinate"
			value={Math.min(100, ratio * 100)}
			color={ratio >= 1 ? "success" : ratio >= pace ? "primary" : "warning"}
			sx={{ height: 5, borderRadius: 3, mt: 0.5 }}
			aria-label={`${formatPercent(ratio)} da meta`}
		/>
	);
}

// ---------- Metas ----------

export function GoalsPanel({ data }: { data: Dashboard }) {
	const { isManager } = useAuth();
	const [open, setOpen] = useState(false);
	const { rows, month, dayOfMonth, daysInMonth } = data.goals;
	const pace = dayOfMonth / daysInMonth;
	const monthLabel = format(new Date(`${month}-15T12:00:00`), "MMMM 'de' yyyy", { locale: ptBR });
	const total = rows.reduce(
		(acc, r) => ({
			targetSales: acc.targetSales + r.targetSales,
			targetRevenue: acc.targetRevenue + r.targetRevenue,
			sales: acc.sales + r.sales,
			revenue: acc.revenue + r.revenue,
			ids: [...acc.ids, ...r.ids],
		}),
		{ targetSales: 0, targetRevenue: 0, sales: 0, revenue: 0, ids: [] as number[] },
	);
	const cell = (value: number, target: number, ids: number[], title: string, money?: boolean) => (
		<td className="px-2 py-2 text-right min-w-[130px]">
			<div className="tabular-nums">
				<DrillNumber ids={ids} title={title} strong>
					{money ? formatCurrency(value) : value}
				</DrillNumber>
				<span className="opacity-60"> / {target ? (money ? formatCurrency(target) : target) : "sem meta"}</span>
			</div>
			<Progress value={value} target={target} pace={pace} />
		</td>
	);
	return (
		<Panel
			title="Metas do mês"
			subtitle={`${monthLabel} · dia ${dayOfMonth} de ${daysInMonth} (${formatPercent(pace)} do mês)`}
			info="Vendas e receita nova (valor mensal) fechadas no mês corrente, por responsável, contra a meta definida pela gestão. A barra fica amarela quando o atingido está abaixo do ritmo esperado para o dia do mês."
			action={
				isManager && (
					<Button
						size="small"
						variant="outlined"
						color="inherit"
						startIcon={<Target size={14} strokeWidth={1.5} />}
						onClick={() => setOpen(true)}
					>
						Definir metas
					</Button>
				)
			}
		>
			{rows.length === 0 ? (
				<EmptyState
					compact
					icon={<Target size={28} strokeWidth={1.5} />}
					title="Nenhuma meta definida para o mês"
					description={isManager ? "Use “Definir metas” para lançar vendas e receita por vendedor." : undefined}
				/>
			) : (
				<div className="overflow-x-auto">
					<table className="w-full text-[13px]">
						<TableHead columns={["Vendedor", "Vendas", "Receita nova (mês)"]} />
						<tbody>
							{rows.map((r) => (
								<tr key={r.user.id} className="border-b last:border-b-0">
									<td className="py-2 pr-3">
										<UserCell user={r.user} />
									</td>
									{cell(r.sales, r.targetSales, r.ids, `Vendas do mês · ${r.user.name}`)}
									{cell(r.revenue, r.targetRevenue, r.ids, `Vendas do mês · ${r.user.name}`, true)}
								</tr>
							))}
							{rows.length > 1 && (
								<tr className="border-t-2">
									<td className="py-2 pr-3 font-semibold">Time</td>
									{cell(total.sales, total.targetSales, total.ids, "Vendas do mês · time")}
									{cell(total.revenue, total.targetRevenue, total.ids, "Vendas do mês · time", true)}
								</tr>
							)}
						</tbody>
					</table>
				</div>
			)}
			{open && <GoalsDialog month={month} onClose={() => setOpen(false)} />}
		</Panel>
	);
}

// ---------- Previsão ----------

export function ForecastPanel({ data }: { data: Dashboard }) {
	const { isManager } = useAuth();
	const [open, setOpen] = useState(false);
	const f = data.forecast;
	return (
		<Panel
			title="Previsão e receita recorrente"
			info="MRR: soma do valor mensal dos clientes ganhos que não cancelaram. ARR = MRR × 12. Pipeline ponderado: valor mensal de cada lead em aberto multiplicado pela probabilidade da etapa, definida pela gestão."
			subtitle="Carteira atual e o que o pipeline deve virar"
			action={
				isManager && (
					<Button
						size="small"
						variant="outlined"
						color="inherit"
						startIcon={<Settings2 size={14} strokeWidth={1.5} />}
						onClick={() => setOpen(true)}
					>
						Probabilidades
					</Button>
				)
			}
		>
			<div className="grid grid-cols-3 gap-3">
				<Stat
					label="MRR"
					value={formatCurrency(f.mrr)}
					ids={f.customerIds}
					hint={<DeltaHint current={f.mrr} previous={f.mrrAtStart} label="no período" />}
				/>
				<Stat label="ARR" value={formatCurrency(f.arr)} ids={f.customerIds} hint={`${f.customers} clientes ativos`} />
				<Stat
					label="Pipeline ponderado"
					value={`${formatCurrency(f.weighted)}/mês`}
					ids={data.kpiIds.open}
					hint={`≈ ${f.expectedDeals.toFixed(1)} vendas esperadas`}
				/>
			</div>
			<div className="grid grid-cols-3 gap-3">
				<Stat
					label="Previstos para este mês"
					value={`${formatCurrency(f.expectedThisMonth.value)}/mês`}
					ids={f.expectedThisMonth.ids}
					hint={`${f.expectedThisMonth.count} ${f.expectedThisMonth.count === 1 ? "lead" : "leads"} com o mês informado`}
				/>
				<Stat
					label="Previsão vencida"
					value={f.overdueExpected.count}
					ids={f.overdueExpected.ids}
					tone={f.overdueExpected.count > 0 ? "warning.main" : undefined}
					hint="Mês previsto já passou"
				/>
				<Stat
					label="Adiados 2x ou mais"
					value={f.postponed.count}
					ids={f.postponed.ids}
					tone={f.postponed.count > 0 ? "warning.main" : undefined}
					hint="Mês de fechamento empurrado"
				/>
			</div>
			<div className="overflow-x-auto">
				<table className="w-full text-[13px]">
					<TableHead columns={["Etapa", "Leads", "Valor/mês", "Probabilidade", "Ponderado"]} />
					<tbody>
						{f.stages.map((s) => (
							<tr key={s.stage} className="border-b last:border-b-0">
								<td className="py-2 pr-3">{STAGE_META[s.stage].label}</td>
								<td className="px-2 text-right">
									<DrillNumber ids={s.ids} title={`Pipeline · ${STAGE_META[s.stage].label}`}>
										{s.count}
									</DrillNumber>
								</td>
								<td className="px-2 text-right tabular-nums">{formatCurrency(s.value)}</td>
								<td className="px-2 text-right tabular-nums">{s.probability}%</td>
								<td className="px-2 text-right tabular-nums font-semibold">{formatCurrency(s.weighted)}</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
			{open && <ProbabilitiesDialog initial={f.probabilities} onClose={() => setOpen(false)} />}
		</Panel>
	);
}

// ---------- Velocidade ----------

export function VelocityPanel({ data }: { data: Dashboard }) {
	const hasData = data.velocity.some((v) => v.exits > 0);
	return (
		<Panel
			title="Velocidade do funil"
			subtitle={`Saídas de etapa nos últimos ${data.period.days} dias · use o filtro de vendedor no topo`}
			info="Para cada lead que saiu de uma etapa no período: quanto tempo ficou nela e para onde foi. Conversão = avançou de etapa (ou ganhou) ÷ total que saiu. Perdas e ida para nutrição contam como saída sem conversão."
			exportTable={() => ({
				columns: [
					{ key: "stage", label: "Etapa" },
					{ key: "exits", label: "Saíram", type: "number" },
					{ key: "avgDays", label: "Tempo médio (dias)", type: "number" },
					{ key: "advanced", label: "Avançaram", type: "number" },
					{ key: "dropped", label: "Perdidos/nutrição", type: "number" },
					{ key: "conversion", label: "Conversão", type: "percent" },
				],
				rows: data.velocity.map((v) => ({ ...v, stage: STAGE_META[v.stage].label })),
			})}
		>
			{!hasData ? (
				<EmptyState compact title="Nenhuma mudança de etapa no período" />
			) : (
				<div className="overflow-x-auto">
					<table className="w-full text-[13px]">
						<TableHead columns={["Etapa", "Saíram", "Tempo médio", "Avançaram", "Perdidos/nutrição", "Conversão"]} />
						<tbody>
							{data.velocity.map((v) => {
								const label = STAGE_META[v.stage].label;
								return (
									<tr key={v.stage} className="border-b last:border-b-0">
										<td className="py-2 pr-3">{label}</td>
										<td className="px-2 text-right">
											<DrillNumber ids={v.ids} title={`Saíram de ${label}`}>
												{v.exits}
											</DrillNumber>
										</td>
										<td className="px-2 text-right tabular-nums">{days(v.avgDays)}</td>
										<td className="px-2 text-right">
											<DrillNumber ids={v.advancedIds} title={`Avançaram de ${label}`}>
												{v.advanced}
											</DrillNumber>
										</td>
										<td className="px-2 text-right">
											<DrillNumber ids={v.droppedIds} title={`Perdidos ou em nutrição a partir de ${label}`}>
												{v.dropped}
											</DrillNumber>
										</td>
										<td className="px-2 text-right tabular-nums font-semibold">{formatPercent(v.conversion)}</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
			)}
		</Panel>
	);
}

// ---------- Atividade ----------

export function ActivityPanel({ data }: { data: Dashboard }) {
	const a = data.activity;
	const staleRule = Object.entries(a.staleDays)
		.map(([stage, n]) => `${STAGE_META[stage as keyof typeof STAGE_META].label} ${n} dias`)
		.join(", ");
	return (
		<Panel
			title="Atividade do time"
			subtitle={`Semana desde ${format(new Date(a.weekStart), "EEEE, dd/MM", { locale: ptBR })}`}
			info={`Contatos: ligações, e-mails e WhatsApp registrados, mais reuniões concluídas na semana. Parados: leads em aberto sem nota, contato ou reunião há mais tempo que o limite da etapa (${staleRule}).`}
		>
			<div className="grid grid-cols-3 gap-3">
				<Stat
					label="Contatos na semana"
					value={a.totals.contacts}
					hint={<DeltaHint current={a.totals.contacts} previous={a.totals.contactsPrev} label="vs. semana anterior" />}
				/>
				<Stat label="Cadências em andamento" value={a.totals.cadences} ids={a.ids.cadences} />
				<Stat
					label="Leads parados"
					value={a.totals.stale}
					ids={a.ids.stale}
					tone={a.totals.stale > 0 ? "warning.main" : undefined}
					hint={
						a.totals.unassignedStale > 0 ? (
							<DrillNumber ids={a.ids.unassignedStale} title="Leads parados · sem responsável">
								{a.totals.unassignedStale} sem responsável
							</DrillNumber>
						) : undefined
					}
				/>
			</div>
			{a.rows.length > 0 && (
				<div className="overflow-x-auto">
					<table className="w-full text-[13px]">
						<TableHead columns={["Vendedor", "Contatos", "Sem. anterior", "Leads tocados", "Cadências", "Parados"]} />
						<tbody>
							{a.rows.map((r) => (
								<tr key={r.user.id} className="border-b last:border-b-0">
									<td className="py-2 pr-3">
										<UserCell user={r.user} />
									</td>
									<td className="px-2 text-right tabular-nums font-semibold">{r.contacts}</td>
									<td className="px-2 text-right tabular-nums opacity-70">{r.contactsPrev}</td>
									<td className="px-2 text-right">
										<DrillNumber ids={r.ids.contacts} title={`Leads contatados na semana · ${r.user.name}`}>
											{r.leadsTouched}
										</DrillNumber>
									</td>
									<td className="px-2 text-right">
										<DrillNumber ids={r.ids.cadences} title={`Cadências em andamento · ${r.user.name}`}>
											{r.cadences}
										</DrillNumber>
									</td>
									<td className="px-2 text-right">
										<DrillNumber ids={r.ids.stale} title={`Leads parados · ${r.user.name}`}>
											<Box component="span" sx={{ color: r.stale > 0 ? "warning.main" : undefined }}>
												{r.stale}
											</Box>
										</DrillNumber>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
		</Panel>
	);
}

// ---------- Primeiro contato ----------

const minutesLabel = (value: number | null) => {
	if (value === null) return "N/A";
	if (value < 60) return `${Math.round(value)} min`;
	if (value < 48 * 60) return `${(value / 60).toFixed(value < 600 ? 1 : 0)} h`;
	return `${Math.round(value / (24 * 60))} dias`;
};

export function FirstContactPanel({ data }: { data: Dashboard }) {
	const f = data.firstContact;
	return (
		<Panel
			title="Tempo até o primeiro contato"
			subtitle={`Leads que chegaram sozinhos nos últimos ${data.period.days} dias · prazo de ${f.slaMinutes} min`}
			info="Do momento em que o lead entra (site, WhatsApp ou demonstração) até a primeira ligação, e-mail ou WhatsApp registrado no CRM. Quanto mais rápido, maior a chance de conversa."
		>
			<div className="grid grid-cols-3 gap-3">
				<Stat label="Mediana" value={minutesLabel(f.medianMinutes)} hint={`${f.contacted} de ${f.total} contatados`} />
				<Stat
					label="Dentro do prazo"
					value={formatPercent(f.withinSlaRate)}
					hint={`${f.withinSla} em até ${f.slaMinutes} min`}
				/>
				<Stat
					label="Ainda sem contato"
					value={f.pending}
					ids={f.pendingIds}
					tone={f.pending > 0 ? "warning.main" : undefined}
				/>
			</div>
			{f.rows.length > 0 && (
				<div className="overflow-x-auto">
					<table className="w-full text-[13px]">
						<TableHead columns={["Vendedor", "Leads", "Mediana", "No prazo", "Sem contato"]} />
						<tbody>
							{f.rows.map((r) => (
								<tr key={r.user.id} className="border-b last:border-b-0">
									<td className="py-2 pr-3">
										<UserCell user={r.user} />
									</td>
									<td className="px-2 text-right tabular-nums">{r.total}</td>
									<td className="px-2 text-right tabular-nums font-semibold">{minutesLabel(r.medianMinutes)}</td>
									<td className="px-2 text-right tabular-nums">{formatPercent(r.withinSlaRate)}</td>
									<td className="px-2 text-right">
										<DrillNumber ids={r.pendingIds} title={`Sem primeiro contato · ${r.user.name}`}>
											<Box component="span" sx={{ color: r.pending > 0 ? "warning.main" : undefined }}>
												{r.pending}
											</Box>
										</DrillNumber>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
		</Panel>
	);
}

// ---------- Trial ----------

export function TrialStatsPanel({ data }: { data: Dashboard }) {
	const t = data.trials;
	return (
		<Panel
			title="Trials"
			subtitle={`Iniciados nos últimos ${data.period.days} dias`}
			info="Acessou: item de primeiro acesso / primeiros passos do roteiro marcado como feito. Conversão: trials convertidos ÷ trials já decididos (convertidos, expirados ou cancelados). Dias até a decisão: do início do trial até a venda, a perda ou o fim do prazo."
		>
			<div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
				<Stat
					label="Iniciados"
					value={t.started}
					ids={t.ids.started}
					hint={<DeltaHint current={t.started} previous={t.prev.started} />}
				/>
				<Stat
					label="Acessaram"
					value={t.accessed}
					ids={t.ids.accessed}
					hint={t.started ? `${formatPercent(t.accessed / t.started)} dos iniciados` : undefined}
				/>
				<Stat
					label="Não acessaram"
					value={t.notAccessed}
					ids={t.ids.notAccessed}
					tone={t.notAccessed > 0 ? "warning.main" : undefined}
				/>
				<Stat
					label="Convertidos"
					value={t.converted}
					ids={t.ids.converted}
					hint={
						<DrillNumber ids={t.ids.decided} title="Trials decididos">
							de {t.decided} {t.decided === 1 ? "decidido" : "decididos"}
						</DrillNumber>
					}
				/>
				<Stat
					label="Conversão"
					value={formatPercent(t.conversion)}
					hint={t.prev.conversion !== null ? `${formatPercent(t.prev.conversion)} no anterior` : undefined}
				/>
				<Stat
					label="Dias até a decisão"
					value={days(t.avgDaysToDecision)}
					hint={t.prev.avgDaysToDecision !== null ? `${days(t.prev.avgDaysToDecision)} no anterior` : undefined}
				/>
			</div>
		</Panel>
	);
}

// ---------- Parceiros ----------

export function PartnersPanel({ data }: { data: Dashboard }) {
	const rows = data.partners;
	const pending = rows.reduce((a, r) => a + r.pendingCommission, 0);
	return (
		<Panel
			title="Parceiros"
			subtitle={`Indicações e vendas dos últimos ${data.period.days} dias · ${formatCurrency(pending)} a pagar`}
			info="Indicações: leads indicados que entraram no período. Vendas e receita: indicados ganhos no período. A pagar: remuneração pendente de todas as vendas indicadas, de qualquer período."
			action={
				<Typography
					component={Link}
					to="/parceiros"
					variant="caption"
					fontWeight={600}
					sx={{ color: "text.secondary", "&:hover": { color: "text.primary" } }}
				>
					Abrir parceiros
				</Typography>
			}
		>
			{rows.length === 0 ? (
				<EmptyState compact title="Nenhuma indicação no período" />
			) : (
				<div className="overflow-x-auto">
					<table className="w-full text-[13px]">
						<TableHead columns={["Parceiro", "Indicações", "Vendas", "Receita", "A pagar"]} />
						<tbody>
							{rows.map((r) => {
								const name = r.partner.companyName ?? r.partner.name;
								return (
									<tr key={r.partner.id} className="border-b last:border-b-0">
										<td className="py-2 pr-3 font-medium truncate max-w-[200px]">{name}</td>
										<td className="px-2 text-right">
											<DrillNumber ids={r.ids} title={`Indicações · ${name}`}>
												{r.referrals}
											</DrillNumber>
										</td>
										<td className="px-2 text-right">
											<DrillNumber ids={r.wonIds} title={`Vendas indicadas · ${name}`} strong>
												{r.won}
											</DrillNumber>
										</td>
										<td className="px-2 text-right tabular-nums">{formatCurrency(r.wonValue)}</td>
										<td className="px-2 text-right">
											<DrillNumber ids={r.pendingIds} title={`Remuneração a pagar · ${name}`}>
												{formatCurrency(r.pendingCommission)}
											</DrillNumber>
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
			)}
		</Panel>
	);
}

// ---------- Pós-venda ----------

export function PostSalePanel({ data }: { data: Dashboard }) {
	const p = data.postSale;
	const label = (health: keyof typeof HEALTH_META | null) => (health ? HEALTH_META[health].label : "Sem avaliação");
	return (
		<Panel
			title="Pós-venda"
			subtitle="Clientes por saúde e cancelamentos do período"
			info="Saúde atual de todos os clientes ganhos. Cancelamentos: clientes marcados como Cancelou no período, com o valor mensal perdido."
			action={
				<Typography
					component={Link}
					to="/pos-venda"
					variant="caption"
					fontWeight={600}
					sx={{ color: "text.secondary", "&:hover": { color: "text.primary" } }}
				>
					Abrir pós-venda
				</Typography>
			}
		>
			<HorizontalBars
				labelWidth={110}
				rows={p.health
					.filter((h) => h.count > 0 || h.health !== null)
					.map((h) => ({
						key: h.health ?? "none",
						label: label(h.health),
						value: h.count,
						display: String(h.count),
						tooltip: `${label(h.health)}: ${h.count} clientes, ${formatCurrency(h.value)}/mês`,
						ids: h.ids,
						drillTitle: `Clientes · ${label(h.health)}`,
					}))}
			/>
			<div className="grid grid-cols-2 gap-3 pt-1">
				<Stat
					label="Cancelamentos no período"
					value={p.churned}
					ids={p.churnedIds}
					tone={p.churned > 0 ? "error.main" : undefined}
					hint={<DeltaHint current={p.churned} previous={p.churnedPrev} lowerIsBetter />}
				/>
				<Stat label="MRR cancelado" value={`${formatCurrency(p.churnedValue)}/mês`} ids={p.churnedIds} />
			</div>
			{p.churnReasons.length > 0 && (
				<ul className="space-y-1">
					{p.churnReasons.map((r) => (
						<li key={r.reason} className="flex justify-between text-[13px]">
							<span>{r.reason}</span>
							<DrillNumber ids={r.ids} title={`Cancelamentos · ${r.reason}`} strong>
								{r.count}
							</DrillNumber>
						</li>
					))}
				</ul>
			)}
		</Panel>
	);
}

// ---------- Onde o lead trava ----------

export function StuckPanel({ data }: { data: Dashboard }) {
	const { rows, biggestLoss, slowest } = data.stuck;
	const hasData = rows.some((r) => r.exits > 0 || r.openNow > 0);
	const maxDays = Math.max(1, ...rows.map((r) => r.avgDays ?? 0));
	return (
		<Panel
			title="Onde o lead trava"
			subtitle={`Passagem e tempo nos últimos ${data.period.days} dias · abertos e parados agora`}
			info="Passagem = saiu da etapa avançando (ou ganhando) ÷ total que saiu no período. Perda = foi perdido ou para nutrição a partir da etapa. Parados = abertos sem contato há mais dias que o limite da etapa. Os destaques só aparecem com pelo menos 3 saídas."
			exportTable={() => ({
				columns: [
					{ key: "stage", label: "Etapa" },
					{ key: "exits", label: "Saíram no período", type: "number" },
					{ key: "conversion", label: "Passagem", type: "percent" },
					{ key: "dropRate", label: "Perda", type: "percent" },
					{ key: "avgDays", label: "Dias médios", type: "number" },
					{ key: "openNow", label: "Abertos agora", type: "number" },
					{ key: "staleNow", label: "Parados agora", type: "number" },
				],
				rows: rows.map((r) => ({ ...r, stage: STAGE_META[r.stage].label })),
			})}
		>
			{!hasData ? (
				<EmptyState compact title="Sem movimento no período" />
			) : (
				<>
					{(biggestLoss || slowest) && (
						<div className="flex flex-wrap gap-2">
							{biggestLoss && (
								<Box
									className="rounded-lg px-3 py-1.5 text-[13px]"
									sx={{ bgcolor: "error.main", color: "error.contrastText" }}
								>
									Maior perda: <b>{STAGE_META[biggestLoss].label}</b>
								</Box>
							)}
							{slowest && (
								<Box
									className="rounded-lg px-3 py-1.5 text-[13px]"
									sx={{ bgcolor: "warning.main", color: "warning.contrastText" }}
								>
									Mais lenta: <b>{STAGE_META[slowest].label}</b>
								</Box>
							)}
						</div>
					)}
					<div className="overflow-x-auto">
						<table className="w-full text-[13px]">
							<TableHead columns={["Etapa", "Passagem", "Perda", "Dias médios", "Abertos", "Parados"]} />
							<tbody>
								{rows.map((r) => {
									const label = STAGE_META[r.stage].label;
									return (
										<tr key={r.stage} className="border-b last:border-b-0">
											<td className="py-2 pr-3">{label}</td>
											<td className="px-2 text-right tabular-nums font-semibold">{formatPercent(r.conversion)}</td>
											<td
												className="px-2 text-right tabular-nums"
												style={r.stage === biggestLoss ? { fontWeight: 700 } : undefined}
											>
												{formatPercent(r.dropRate)}
											</td>
											<td className="px-2">
												<div className="flex items-center justify-end gap-2">
													<Box
														className="h-1.5 rounded-full hidden sm:block"
														sx={{
															width: `${Math.round(((r.avgDays ?? 0) / maxDays) * 60)}px`,
															bgcolor: r.stage === slowest ? "warning.main" : "action.disabled",
														}}
													/>
													<span className="tabular-nums">{days(r.avgDays)}</span>
												</div>
											</td>
											<td className="px-2 text-right">
												<DrillNumber ids={r.openIds} title={`Abertos em ${label}`}>
													{r.openNow}
												</DrillNumber>
											</td>
											<td className="px-2 text-right">
												<DrillNumber ids={r.staleIds} title={`Parados em ${label}`}>
													{r.staleNow}
												</DrillNumber>
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				</>
			)}
		</Panel>
	);
}

// ---------- Origem por campanha (UTM) ----------

export function OriginsPanel({ data }: { data: Dashboard }) {
	const rows = data.origins.slice(0, 15);
	return (
		<Panel
			title="Origem por campanha"
			subtitle="UTMs dos leads que entraram no período, com vendas"
			info="Origem, mídia e campanha vêm dos UTMs do link ou do formulário (pelo RD Station). Convenção: utm_source = de onde veio, utm_medium = tipo de mídia, utm_campaign = <produto>-<público>-<aaaa-mm>."
			exportTable={() => ({
				columns: [
					{ key: "source", label: "Origem" },
					{ key: "medium", label: "Mídia" },
					{ key: "campaign", label: "Campanha" },
					{ key: "leads", label: "Leads", type: "number" },
					{ key: "won", label: "Vendas", type: "number" },
					{ key: "rate", label: "Conversão", type: "percent" },
					{ key: "wonValue", label: "Valor ganho/mês", type: "currency" },
				],
				rows: data.origins.map((o) => ({ ...o, rate: o.leads ? o.won / o.leads : null })),
			})}
		>
			{!rows.length ? (
				<EmptyState compact title="Nenhum lead com UTM no período" />
			) : (
				<div className="overflow-x-auto">
					<table className="w-full text-[13px]">
						<TableHead columns={["Origem / mídia · campanha", "Leads", "Vendas", "Valor/mês"]} />
						<tbody>
							{rows.map((o) => {
								const label = `${[o.source, o.medium].filter(Boolean).join(" / ") || "sem origem"}${o.campaign ? ` · ${o.campaign}` : ""}`;
								return (
									<tr key={label} className="border-b last:border-b-0">
										<td className="py-2 pr-3 break-words">{label}</td>
										<td className="px-2 text-right">
											<DrillNumber ids={o.ids} title={`Leads de ${label}`}>
												{o.leads}
											</DrillNumber>
										</td>
										<td className="px-2 text-right">
											<DrillNumber ids={o.wonIds} title={`Vendas de ${label}`}>
												{o.won}
											</DrillNumber>
										</td>
										<td className="px-2 text-right tabular-nums whitespace-nowrap">{formatCurrency(o.wonValue)}</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
			)}
		</Panel>
	);
}
