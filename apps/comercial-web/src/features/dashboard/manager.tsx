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
import { useState } from "react";
import { Link, useNavigate } from "react-router";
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
 * Pipeline em andamento por etapa: uma barra por etapa, com a parte parada além do prazo em vermelho.
 * O tooltip traz quantidade, valor, quantidade parada e valor parado; clicar abre os negócios da etapa.
 */
export function PipelineStagesCard({
	stages,
	ownerId,
	title = "Pipeline em andamento por etapa",
}: {
	stages: StageMoney[];
	ownerId?: string;
	title?: string;
}) {
	const tone = useTone();
	const [measure, setMeasure] = usePersistentState<"amount" | "count">("comercial.dashboard.pipelineMeasure", "amount");
	const val = (s: StageMoney) => (measure === "amount" ? s.amount : s.count);
	const stalledVal = (s: StageMoney) => (measure === "amount" ? s.stalledAmount : s.stalledCount);
	const fmt = (v: number) => (measure === "amount" ? formatCompactCurrency(v) : String(v));
	const navigate = useNavigate();
	const total = stages.reduce((a, s) => a + s.amount, 0);
	const totalCount = stages.reduce((a, s) => a + s.count, 0);
	const stalled = stages.reduce((a, s) => a + s.stalledAmount, 0);
	return (
		<Panel
			title={title}
			info="Negócios em andamento por etapa. Em vermelho, a parte parada além do prazo da etapa. Clique numa barra para abrir os negócios da etapa."
			exportRows={() => ({
				columns: [
					{ key: "stage", label: "Etapa" },
					{ key: "count", label: "Negócios", type: "number" },
					{ key: "amount", label: "Valor", type: "currency" },
					{ key: "stalledCount", label: "Parados", type: "number" },
					{ key: "stalledAmount", label: "Valor parado", type: "currency" },
				],
				rows: stages.map((s) => ({ ...s, stage: STAGE_META[s.stage].label })),
			})}
			action={
				<ToggleButtonGroup
					size="small"
					exclusive
					value={measure}
					onChange={(_e, v) => v && setMeasure(v)}
					aria-label="Medida"
				>
					<ToggleButton value="amount">R$</ToggleButton>
					<ToggleButton value="count">Qtd.</ToggleButton>
				</ToggleButtonGroup>
			}
		>
			<div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
				<span>
					<span className="text-2xl font-bold">{formatCurrency(total)}</span>{" "}
					<span className="text-sm opacity-70">em {totalCount} negócio(s)</span>
				</span>
				{stalled > 0 && (
					<span className="text-sm">
						<b style={{ color: tone.bad }}>{formatCompactCurrency(stalled)}</b> parado
						{total > 0 && <span className="opacity-70"> ({formatPercent(stalled / total)})</span>}
					</span>
				)}
			</div>
			<StackedBars
				rows={stages.map((s) => ({
					key: s.stage,
					label: STAGE_META[s.stage].label,
					values: { onTime: val(s) - stalledVal(s), stalled: stalledVal(s) },
				}))}
				parts={[
					{ key: "onTime", label: "No prazo", color: tone.ok },
					{ key: "stalled", label: "Parado além do prazo", color: tone.bad },
				]}
				format={measure === "amount" ? formatCurrency : (v) => `${v} negócio(s)`}
				formatAxis={fmt}
				onSelect={(stage) => navigate(stageLink(stage as DealStage, ownerId))}
			/>
		</Panel>
	);
}

/**
 * Funil e onde trava, num cartão só: quantos chegam a cada etapa, quantos passam para a próxima e quanto
 * tempo ficam nela. A maior perda e a etapa mais lenta ganham destaque.
 */
export function FunnelCard({
	conversion,
	avgDays,
	label,
}: {
	conversion: ManagerDashboard["conversion"];
	avgDays: ManagerDashboard["avgDaysInStage"];
	label: string;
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
			title={`Funil e onde o negócio trava (criados ${label})`}
			info={
				'"Passam adiante" é a parte dos que chegaram à etapa que seguiu para a próxima. Dias na etapa: média dos negócios criados no período. Em destaque, a maior perda e a etapa mais lenta.'
			}
			exportRows={() => ({
				columns: [
					{ key: "label", label: "Etapa" },
					{ key: "reached", label: "Chegaram", type: "number" },
					{ key: "fromStart", label: "Do total que entrou", type: "percent" },
					{ key: "rate", label: "Passam para a próxima", type: "percent" },
					{ key: "days", label: "Dias na etapa (média)", type: "number" },
				],
				rows: [
					...rows.map((r) => ({ ...r, fromStart: first ? r.reached / first : null })),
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
						<div className="grid grid-cols-[8.5rem_minmax(12rem,1fr)_7.5rem_minmax(8rem,12rem)] gap-x-4 items-center text-sm min-w-[560px]">
							<span className="text-xs opacity-60 pb-1">Etapa</span>
							<span className="text-xs opacity-60 pb-1 text-center">Chegaram</span>
							<span className="text-xs opacity-60 pb-1 text-center">Passam adiante</span>
							<span className="text-xs opacity-60 pb-1">Dias na etapa (média)</span>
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
