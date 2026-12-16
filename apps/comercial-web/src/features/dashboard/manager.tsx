import { EmptyState } from "@/components/ui/EmptyState";
import { Panel } from "@/components/ui/Panel";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { StackedBars } from "@/features/charts/StackedBars";
import { STAGE_META } from "@/features/deals/constants";
import { useIsDarkMode } from "@/hooks/useIsDarkMode";
import { usePersistentState } from "@/hooks/usePersistentState";
import type { DealStage, ManagerDashboard, StageMoney } from "@/store/api/types";
import { formatCompactCurrency, formatCurrency, formatPercent } from "@/utils/formatters";
import Button from "@mui/material/Button";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { AlertTriangle, Clock, TrendingDown } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link } from "react-router";
import { DEAL_COLUMNS, dealRow } from "./ui";

/** Cores de estado (com rótulo escrito ao lado, nunca só a cor). */
export const TONE = {
	ok: { light: "#257de0", dark: "#338ced" },
	bad: { light: "#ec4647", dark: "#eb6263" },
	warn: { light: "#f2a600", dark: "#d28e05" },
	good: { light: "#008a17", dark: "#0aac23" },
	muted: { light: "#9aa3ad", dark: "#6b7480" },
};
export function useTone() {
	const dark = useIsDarkMode();
	const pick = (k: keyof typeof TONE) => (dark ? TONE[k].dark : TONE[k].light);
	return { ok: pick("ok"), bad: pick("bad"), warn: pick("warn"), good: pick("good"), muted: pick("muted") };
}

const stageLink = (stage: DealStage, ownerId?: string) => {
	const params = new URLSearchParams({ stage, status: "OPEN", label: STAGE_META[stage].label });
	if (ownerId) params.set("ownerId", ownerId);
	return `/negocios?${params}`;
};

/**
 * Funil e onde trava, num cartão só: quantos chegam a cada etapa, quantos passam para a próxima e quanto
 * tempo ficam nela. A maior perda e a etapa mais lenta ganham destaque.
 */
export function FunnelCard({
	conversion,
	avgDays,
	label,
	stages,
	ownerId,
}: {
	conversion: ManagerDashboard["conversion"];
	avgDays: ManagerDashboard["avgDaysInStage"];
	label: string;
	/** Em andamento hoje por etapa: vira a última coluna, com a parte parada em vermelho. */
	stages?: StageMoney[];
	ownerId?: string;
}) {
	const tone = useTone();
	const last = conversion[conversion.length - 1];
	const rows = conversion.map((c, i) => ({
		key: c.stage as string,
		label: STAGE_META[c.stage].label,
		reached: c.reached,
		rate: c.rate,
		nextLabel: conversion[i + 1] ? STAGE_META[conversion[i + 1].stage].label : "Ganho",
		days: avgDays.find((a) => a.stage === c.stage)?.days ?? null,
	}));
	const won = last?.advanced ?? 0;
	const first = rows[0]?.reached ?? 0;
	const eligible = rows.filter((r) => r.rate !== null && r.reached >= 3);
	const worst = eligible.reduce<(typeof rows)[number] | null>(
		(acc, r) => (acc === null || (r.rate ?? 1) < (acc.rate ?? 1) ? r : acc),
		null,
	);
	const slowest = rows.reduce<(typeof rows)[number] | null>(
		(acc, r) => (r.days !== null && (acc === null || r.days > (acc.days ?? 0)) ? r : acc),
		null,
	);
	const maxDays = Math.max(1, ...rows.map((r) => r.days ?? 0));
	return (
		<Panel
			title={`Onde o negócio trava (criados ${label})`}
			info={
				'"Passam adiante" é a parte dos que chegaram à etapa que seguiu para a próxima. Dias na etapa: média dos negócios criados no período. "Em andamento hoje" vale para todos os negócios abertos, de qualquer data.'
			}
			exportRows={() => ({
				columns: [
					{ key: "label", label: "Etapa" },
					{ key: "reached", label: "Chegaram", type: "number" },
					{ key: "fromStart", label: "Do total que entrou", type: "percent" },
					{ key: "rate", label: "Passam para a próxima", type: "percent" },
					{ key: "days", label: "Dias na etapa (média)", type: "number" },
					{ key: "openCount", label: "Em andamento hoje", type: "number" },
					{ key: "openAmount", label: "Valor em andamento", type: "currency" },
					{ key: "stalledCount", label: "Parados", type: "number" },
				],
				rows: [
					...rows.map((r) => {
						const s = stages?.find((x) => x.stage === r.key);
						return {
							...r,
							fromStart: first ? r.reached / first : null,
							openCount: s?.count ?? null,
							openAmount: s?.amount ?? null,
							stalledCount: s?.stalledCount ?? null,
						};
					}),
					{ label: "Ganho", reached: won, fromStart: first ? won / first : null, rate: null, days: null },
				],
			})}
		>
			{first === 0 ? (
				<EmptyState compact title="Nenhum negócio criado no período" />
			) : (
				<>
					<div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
						<span>
							De <b>{first}</b> negócios criados, <b>{won}</b> viraram venda (<b>{formatPercent(won / first)}</b>)
						</span>
						{worst && worst.rate !== null && (
							<span className="inline-flex items-center gap-1">
								<TrendingDown size={15} style={{ color: tone.bad }} aria-hidden />
								Maior perda: {worst.label} → {worst.nextLabel}, só <b>{formatPercent(worst.rate)}</b> passam
							</span>
						)}
						{slowest && slowest.days !== null && (
							<span className="inline-flex items-center gap-1">
								<Clock size={15} style={{ color: tone.warn }} aria-hidden />
								Mais lenta: {slowest.label}, <b>{slowest.days.toFixed(0)} dias</b> em média
							</span>
						)}
					</div>
					<div className="overflow-x-auto">
						<div
							className={`grid gap-x-4 items-center text-sm ${
								stages
									? "grid-cols-[8.5rem_minmax(12rem,1fr)_7.5rem_minmax(8rem,12rem)_minmax(7rem,10rem)] min-w-[720px]"
									: "grid-cols-[8.5rem_minmax(12rem,1fr)_7.5rem_minmax(8rem,12rem)] min-w-[560px]"
							}`}
						>
							<span className="text-xs opacity-60 pb-1">Etapa</span>
							<span className="text-xs opacity-60 pb-1 text-center">Chegaram</span>
							<span className="text-xs opacity-60 pb-1 text-center">Passam adiante</span>
							<span className="text-xs opacity-60 pb-1">Dias na etapa (média)</span>
							{stages && <span className="text-xs opacity-60 pb-1 text-right">Em andamento hoje</span>}
							{[...rows, { key: "WON", label: "Ganho", reached: won, rate: null, nextLabel: "", days: null }].map(
								(r) => {
									const isWorst = worst?.key === r.key;
									const isSlowest = slowest?.key === r.key;
									const pct = first ? r.reached / first : 0;
									return (
										<div key={r.key} className="contents">
											<span className={`py-1.5 ${r.key === "WON" ? "font-bold" : ""}`}>{r.label}</span>
											<div className="flex justify-center py-1.5">
												<div
													className="h-7 rounded flex items-center justify-center text-xs font-semibold text-white whitespace-nowrap px-1"
													style={{
														width: `${Math.max(pct * 100, 14)}%`,
														background: r.key === "WON" ? tone.good : tone.ok,
													}}
													title={`${r.reached} negócio(s), ${formatPercent(pct)} do total`}
												>
													{r.reached} · {formatPercent(pct)}
												</div>
											</div>
											<span
												className="text-center tabular-nums"
												style={isWorst ? { color: tone.bad, fontWeight: 700 } : undefined}
											>
												{r.rate === null ? "" : `↓ ${formatPercent(r.rate)}`}
												{isWorst && (
													<AlertTriangle size={13} className="inline ml-1 -mt-0.5" aria-label="maior perda" />
												)}
											</span>
											<div className="flex items-center gap-2">
												{r.days !== null && (
													<>
														<div className="flex-1 h-2.5 rounded bg-gray-500/10 overflow-hidden">
															<div
																className="h-full rounded"
																style={{
																	width: `${(r.days / maxDays) * 100}%`,
																	background: isSlowest ? tone.warn : tone.muted,
																}}
															/>
														</div>
														<span
															className="w-12 text-right tabular-nums"
															style={isSlowest ? { fontWeight: 700 } : undefined}
														>
															{r.days.toFixed(1)} d
														</span>
													</>
												)}
											</div>
											{stages && <OpenStageCell stage={stages.find((x) => x.stage === r.key)} ownerId={ownerId} />}
										</div>
									);
								},
							)}
						</div>
					</div>
				</>
			)}
		</Panel>
	);
}

function OpenStageCell({ stage, ownerId }: { stage?: StageMoney; ownerId?: string }) {
	const tone = useTone();
	if (!stage) return <span />;
	return (
		<Link to={stageLink(stage.stage, ownerId)} className="text-right tabular-nums hover:underline leading-tight">
			<b>{stage.count}</b> · {formatCompactCurrency(stage.amount)}
			{stage.stalledCount > 0 && (
				<span className="block text-xs" style={{ color: tone.bad }}>
					{stage.stalledCount} parado(s)
				</span>
			)}
		</Link>
	);
}

/** Negócios parados além do prazo: total em destaque, resumo por etapa e a lista com valor e dias de atraso. */
export function StalledCard({
	stalled,
	stages,
	ownerId,
}: {
	stalled: ManagerDashboard["stalled"];
	stages: StageMoney[];
	ownerId?: string;
}) {
	const tone = useTone();
	const [sort, setSort] = usePersistentState<"amount" | "days">("comercial.dashboard.stalledSort", "amount");
	const [all, setAll] = useState(false);
	const count = stages.reduce((a, s) => a + s.stalledCount, 0);
	const amount = stages.reduce((a, s) => a + s.stalledAmount, 0);
	const sorted = [...stalled].sort((a, b) =>
		sort === "amount" ? b.amount - a.amount : b.daysInStage - b.stalledLimit - (a.daysInStage - a.stalledLimit),
	);
	const shown = all ? sorted : sorted.slice(0, 8);
	return (
		<Panel
			title="Parados além do prazo"
			info="Negócios que passaram do prazo da etapa sem mudar de etapa (Novo lead 3 dias, Pré-atendimento 7, Apresentação e Proposta 14, Contrato 10). Entre parênteses, os dias além do prazo."
			accent={tone.bad}
			action={
				count > 0 && (
					<ToggleButtonGroup size="small" exclusive value={sort} onChange={(_e, v) => v && setSort(v)}>
						<ToggleButton value="amount">Maior valor</ToggleButton>
						<ToggleButton value="days">Mais atrasado</ToggleButton>
					</ToggleButtonGroup>
				)
			}
			exportRows={
				count > 0
					? () => ({
							columns: [
								...DEAL_COLUMNS,
								{ key: "days", label: "Dias na etapa", type: "number" as const },
								{ key: "limit", label: "Prazo da etapa", type: "number" as const },
								{ key: "link", label: "Link" },
							],
							rows: sorted.map((deal) => ({ ...dealRow(deal), days: deal.daysInStage, limit: deal.stalledLimit })),
						})
					: undefined
			}
		>
			{count === 0 ? (
				<Typography variant="body2" color="text.secondary">
					Nenhum negócio parado. Bom trabalho.
				</Typography>
			) : (
				<div className="flex items-baseline gap-2 flex-wrap">
					<span className="text-2xl font-bold" style={{ color: tone.bad }}>
						{formatCurrency(amount)}
					</span>
					<span className="text-sm opacity-80">em {count} negócio(s)</span>
				</div>
			)}
			{count > 0 && (
				<>
					<div className="flex flex-wrap gap-2">
						{stages
							.filter((s) => s.stalledCount > 0)
							.map((s) => (
								<Link
									key={s.stage}
									to={stageLink(s.stage, ownerId)}
									className="text-xs rounded-full px-2.5 py-1 bg-gray-500/10 hover:bg-gray-500/20"
								>
									{STAGE_META[s.stage].label}: <b>{s.stalledCount}</b> · {formatCompactCurrency(s.stalledAmount)}
								</Link>
							))}
					</div>
					<div className="flex flex-col divide-y divide-gray-500/15">
						{shown.map((deal) => {
							const late = deal.daysInStage - deal.stalledLimit;
							return (
								<div
									key={deal.id}
									className="py-2 text-sm grid grid-cols-[minmax(0,1fr)_6rem_6.5rem] items-center gap-x-3"
								>
									<div className="flex items-center gap-2 min-w-0">
										{deal.owner && <UserAvatar user={deal.owner} size={22} />}
										<div className="min-w-0">
											<Link to={`/negocios/${deal.id}`} className="hover:underline font-semibold block truncate">
												{deal.company.name}
											</Link>
											<span className="text-xs opacity-70 block truncate">
												{deal.service.name} · {STAGE_META[deal.stage].label}
											</span>
										</div>
									</div>
									<span className="text-right font-semibold tabular-nums">
										{deal.amount ? formatCompactCurrency(deal.amount) : "-"}
									</span>
									<span
										className="text-right whitespace-nowrap text-xs"
										title={`Prazo da etapa: ${deal.stalledLimit} dias`}
									>
										<b style={{ color: tone.bad }}>{deal.daysInStage} dias</b>
										<span className="opacity-70"> (+{late})</span>
									</span>
								</div>
							);
						})}
					</div>
					{sorted.length > 8 && (
						<Button size="small" className="self-end" onClick={() => setAll(!all)}>
							{all ? "Mostrar menos" : `Ver todos (${sorted.length})`}
						</Button>
					)}
				</>
			)}
		</Panel>
	);
}

/** Atividade por executivo: uma barra segmentada (contatos, reuniões, FUPs) e as atrasadas em destaque. */
export function ActivityCard({ rows, label }: { rows: ManagerDashboard["activitiesByUser"]; label: string }) {
	const tone = useTone();
	const dark = useIsDarkMode();
	const colors = dark ? ["#338ced", "#e76624", "#00a888"] : ["#257de0", "#f47230", "#00b894"];
	const parts = [
		{ key: "calls" as const, label: "Ligações, e-mails e WhatsApp", color: colors[0] },
		{ key: "meetings" as const, label: "Reuniões", color: colors[1] },
		{ key: "followUps" as const, label: "Retornos", color: colors[2] },
	];
	const sorted = [...rows].sort((a, b) => b.calls + b.meetings + b.followUps - (a.calls + a.meetings + a.followUps));
	const late = sorted.filter((a) => a.overdue > 0).sort((a, b) => b.overdue - a.overdue);
	return (
		<Panel
			title={`Atividade por executivo (${label})`}
			info="Ligações, e-mails, WhatsApp, reuniões e retornos registrados no período. Passe o mouse na barra para ver os números; anotações e negócios em andamento vão na exportação."
			exportRows={() => ({
				columns: [
					{ key: "name", label: "Executivo" },
					{ key: "calls", label: "Ligações, e-mails e WhatsApp", type: "number" },
					{ key: "meetings", label: "Reuniões", type: "number" },
					{ key: "followUps", label: "Retornos", type: "number" },
					{ key: "notes", label: "Anotações", type: "number" },
					{ key: "overdue", label: "Tarefas atrasadas", type: "number" },
					{ key: "openDeals", label: "Negócios em andamento", type: "number" },
				],
				rows: rows.map((a) => ({ ...a, name: a.user.name })),
			})}
		>
			{!sorted.length ? (
				<EmptyState compact title="Nenhuma atividade no período" />
			) : (
				<>
					<StackedBars
						rows={sorted.map((a) => ({
							key: a.user.id,
							label: a.user.name,
							values: { calls: a.calls, meetings: a.meetings, followUps: a.followUps },
						}))}
						parts={parts}
						format={(v) => String(v)}
						labelWidth={150}
					/>
					{late.length > 0 && (
						<div className="flex flex-wrap items-center gap-2 text-sm">
							<span className="inline-flex items-center gap-1 font-semibold" style={{ color: tone.bad }}>
								<AlertTriangle size={14} aria-hidden /> Tarefas atrasadas:
							</span>
							{late.map((a) => (
								<span
									key={a.user.id}
									className="inline-flex items-center gap-1.5 rounded-full pl-1 pr-2.5 py-0.5 bg-gray-500/10"
								>
									<UserAvatar user={a.user} size={20} />
									{a.user.name.split(" ")[0]} <b>{a.overdue}</b>
								</span>
							))}
						</div>
					)}
				</>
			)}
		</Panel>
	);
}

/**
 * Gestor: "onde eu atuo esta semana?". Até 4 frases curtas, da mais grave para a menos grave,
 * montadas com o que o painel já carrega. Sem alerta, uma linha dizendo que está tudo em dia.
 */
export function ManagerAlerts({ data, label }: { data: ManagerDashboard; label: string }) {
	const tone = useTone();
	const alerts: { key: string; text: ReactNode; to?: string }[] = [];
	const stalledAmount = data.funnel.reduce((a, s) => a + s.stalledAmount, 0);
	const stalledCount = data.funnel.reduce((a, s) => a + s.stalledCount, 0);
	if (stalledCount > 0)
		alerts.push({
			key: "stalled",
			text: (
				<>
					<b>{stalledCount}</b> negócio(s) parado(s) além do prazo da etapa, somando{" "}
					<b>{formatCurrency(stalledAmount)}</b>.
				</>
			),
		});
	const late = [...data.activitiesByUser].filter((a) => a.overdue > 0).sort((a, b) => b.overdue - a.overdue);
	if (late.length)
		alerts.push({
			key: "overdue",
			text: (
				<>
					Tarefas atrasadas:{" "}
					{late.slice(0, 3).map((a, i) => (
						<span key={a.user.id}>
							{i > 0 && ", "}
							{a.user.name.split(" ")[0]} (<b>{a.overdue}</b>)
						</span>
					))}
					{late.length > 3 && ` e mais ${late.length - 3}`}.
				</>
			),
		});
	const worst = data.conversion
		.map((c, i) => ({ c, next: data.conversion[i + 1] }))
		.filter((x) => x.c.rate !== null && x.c.reached >= 3)
		.sort((a, b) => (a.c.rate ?? 1) - (b.c.rate ?? 1))[0];
	if (worst && (worst.c.rate ?? 1) < 0.5)
		alerts.push({
			key: "conversion",
			text: (
				<>
					Só <b>{formatPercent(worst.c.rate ?? 0)}</b> dos negócios passam de {STAGE_META[worst.c.stage].label} para{" "}
					{worst.next ? STAGE_META[worst.next.stage].label : "Ganho"} ({label}).
				</>
			),
		});
	const withoutMeetings = data.activitiesByUser.filter(
		(a) => a.openDeals > 0 && !data.meetingsByUser.some((m) => m.user.id === a.user.id && m.held > 0),
	);
	if (withoutMeetings.length)
		alerts.push({
			key: "meetings",
			text: (
				<>
					Sem reunião realizada {label}: {withoutMeetings.map((a) => a.user.name.split(" ")[0]).join(", ")}.
				</>
			),
		});
	const contracts = data.contractsPending.filter((c) => c.daysInStage > 10);
	if (contracts.length)
		alerts.push({
			key: "contracts",
			to: "/contratos",
			text: (
				<>
					<b>{contracts.length}</b> contrato(s) na mesma etapa há mais de 10 dias.
				</>
			),
		});
	return (
		<Panel title="Onde atuar esta semana">
			{alerts.length === 0 ? (
				<Typography variant="body2">Nada fora do prazo. O time está em dia.</Typography>
			) : (
				<ul className="flex flex-col gap-2 text-sm">
					{alerts.slice(0, 4).map((a) => (
						<li key={a.key} className="flex items-start gap-2">
							<AlertTriangle size={15} className="mt-0.5 shrink-0" style={{ color: tone.warn }} aria-hidden />
							{a.to ? (
								<Link to={a.to} className="hover:underline">
									{a.text}
								</Link>
							) : (
								<span>{a.text}</span>
							)}
						</li>
					))}
				</ul>
			)}
		</Panel>
	);
}
