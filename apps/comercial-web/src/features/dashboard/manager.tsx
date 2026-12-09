import { EmptyState } from "@/components/ui/EmptyState";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { ExportMenu } from "@/features/charts/ExportMenu";
import { STAGE_META } from "@/features/deals/constants";
import { useIsDarkMode } from "@/hooks/useIsDarkMode";
import { usePersistentState } from "@/hooks/usePersistentState";
import type { DealStage, ManagerDashboard, StageMoney } from "@/store/api/types";
import { formatCompactCurrency, formatCurrency, formatPercent } from "@/utils/formatters";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { AlertTriangle, Clock, TrendingDown } from "lucide-react";
import type { ReactNode } from "react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { Card, DEAL_COLUMNS, Key, dealRow } from "./ui";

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

function TipLine({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
	return (
		<div className="flex justify-between gap-4">
			<span className="opacity-80">{label}</span>
			<b style={tone ? { color: tone } : undefined}>{value}</b>
		</div>
	);
}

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
	const max = Math.max(1, ...stages.map(val));
	const total = stages.reduce((a, s) => a + s.amount, 0);
	const totalCount = stages.reduce((a, s) => a + s.count, 0);
	const stalled = stages.reduce((a, s) => a + s.stalledAmount, 0);
	return (
		<Card
			title={title}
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
						<b style={{ color: tone.bad }}>{formatCurrency(stalled)}</b> parado além do prazo
						{total > 0 && <span className="opacity-70"> ({formatPercent(stalled / total)})</span>}
					</span>
				)}
			</div>
			<div className="flex flex-col gap-4 py-2">
				{stages.map((s) => {
					const v = val(s);
					const sv = stalledVal(s);
					return (
						<Tooltip
							key={s.stage}
							arrow
							placement="top"
							title={
								<div className="flex flex-col gap-0.5 text-xs min-w-48">
									<b className="mb-1">{STAGE_META[s.stage].label}</b>
									<TipLine label="Quantidade" value={s.count} />
									<TipLine label="Valor" value={formatCurrency(s.amount)} />
									<TipLine label="Quantidade parada" value={s.stalledCount} />
									<TipLine label="Valor parado" value={formatCurrency(s.stalledAmount)} />
								</div>
							}
						>
							<Link
								to={stageLink(s.stage, ownerId)}
								className="grid grid-cols-[8.5rem_1fr_6.5rem] items-center gap-3 text-sm rounded hover:bg-gray-500/5 py-0.5"
							>
								<span className="truncate">{STAGE_META[s.stage].label}</span>
								<div className="h-7 flex gap-[2px]" style={{ width: `${(v / max) * 100}%`, minWidth: v ? 4 : 0 }}>
									{v - sv > 0 && <div className="h-full rounded" style={{ flex: v - sv, background: tone.ok }} />}
									{sv > 0 && <div className="h-full rounded" style={{ flex: sv, background: tone.bad }} />}
								</div>
								<span className="text-right tabular-nums whitespace-nowrap">
									<b>{fmt(v)}</b>
									{measure === "amount" && <span className="opacity-60 text-xs"> · {s.count}</span>}
								</span>
							</Link>
						</Tooltip>
					);
				})}
			</div>
			<div className="flex gap-4">
				<Key color={tone.ok}>No prazo</Key>
				<Key color={tone.bad}>Parado além do prazo</Key>
			</div>
		</Card>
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
	onOpenCycle,
}: {
	conversion: ManagerDashboard["conversion"];
	avgDays: ManagerDashboard["avgDaysInStage"];
	label: string;
	onOpenCycle?: () => void;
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
	const totalDays = rows.reduce((a, r) => a + (r.days ?? 0), 0);
	const maxDays = Math.max(1, ...rows.map((r) => r.days ?? 0));
	return (
		<Card
			title={`Funil e onde o negócio trava (criados ${label})`}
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
			action={
				onOpenCycle && (
					<Button size="small" onClick={onOpenCycle}>
						Ver ciclo de venda
					</Button>
				)
			}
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
					<Typography variant="caption" color="text.secondary">
						"Passam adiante" é a parte dos que chegaram à etapa que seguiu para a próxima. Somando as médias, um negócio
						leva cerca de <b>{totalDays.toFixed(0)} dias</b> do lead ao contrato.
					</Typography>
				</>
			)}
		</Card>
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
	const ref = useRef<HTMLDivElement>(null);
	return (
		<Paper
			ref={ref}
			variant="outlined"
			className="p-4 flex flex-col gap-3 min-w-0"
			sx={{ borderLeft: `4px solid ${tone.bad}` }}
		>
			<div className="flex items-start justify-between gap-2 flex-wrap">
				<div>
					<Typography variant="subtitle2" className="font-bold">
						Parados além do prazo
					</Typography>
					{count === 0 ? (
						<Typography variant="body2" color="text.secondary">
							Nenhum negócio parado. Bom trabalho.
						</Typography>
					) : (
						<div className="flex items-baseline gap-2 flex-wrap">
							<span className="text-2xl font-bold" style={{ color: tone.bad }}>
								{formatCurrency(amount)}
							</span>
							<span className="text-sm opacity-80">em {count} negócio(s) sem mudar de etapa</span>
						</div>
					)}
				</div>
				{count > 0 && (
					<div className="flex items-center gap-1">
						<ToggleButtonGroup size="small" exclusive value={sort} onChange={(_e, v) => v && setSort(v)}>
							<ToggleButton value="amount">Maior valor</ToggleButton>
							<ToggleButton value="days">Mais atrasado</ToggleButton>
						</ToggleButtonGroup>
						<ExportMenu
							chartRef={ref}
							getTable={() => ({
								title: "Parados além do prazo",
								columns: [
									...DEAL_COLUMNS,
									{ key: "days", label: "Dias na etapa", type: "number" as const },
									{ key: "limit", label: "Prazo da etapa", type: "number" as const },
									{ key: "link", label: "Link" },
								],
								rows: sorted.map((deal) => ({ ...dealRow(deal), days: deal.daysInStage, limit: deal.stalledLimit })),
							})}
						/>
					</div>
				)}
			</div>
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
					<div className="flex justify-between items-center gap-2 flex-wrap">
						<Typography variant="caption" color="text.secondary">
							Entre parênteses, os dias além do prazo da etapa (Novo lead 3, Pré-atendimento 7, Apresentação e Proposta
							14, Contrato 10).
						</Typography>
						{sorted.length > 8 && (
							<Button size="small" onClick={() => setAll(!all)}>
								{all ? "Mostrar menos" : `Ver todos (${sorted.length})`}
							</Button>
						)}
					</div>
				</>
			)}
		</Paper>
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
		{ key: "followUps" as const, label: "FUPs", color: colors[2] },
	];
	const sorted = [...rows].sort((a, b) => b.calls + b.meetings + b.followUps - (a.calls + a.meetings + a.followUps));
	const max = Math.max(1, ...sorted.map((r) => r.calls + r.meetings + r.followUps));
	return (
		<Card
			title={`Atividade por executivo (${label})`}
			exportRows={() => ({
				columns: [
					{ key: "name", label: "Executivo" },
					{ key: "calls", label: "Ligações, e-mails e WhatsApp", type: "number" },
					{ key: "meetings", label: "Reuniões", type: "number" },
					{ key: "followUps", label: "FUPs", type: "number" },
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
					<div className="flex flex-wrap gap-4">
						{parts.map((p) => (
							<Key key={p.key} color={p.color}>
								{p.label}
							</Key>
						))}
					</div>
					<div className="overflow-x-auto">
						<div className="grid grid-cols-[minmax(8rem,11rem)_minmax(10rem,1fr)_3rem_6.5rem_5.5rem] gap-x-3 gap-y-2 items-center text-sm min-w-[520px]">
							<span className="text-xs opacity-60">Executivo</span>
							<span className="text-xs opacity-60">Atividades feitas</span>
							<span className="text-xs opacity-60 text-right">Total</span>
							<span className="text-xs opacity-60 text-right">Atrasadas</span>
							<span className="text-xs opacity-60 text-right">Negócios</span>
							{sorted.map((a) => {
								const total = a.calls + a.meetings + a.followUps;
								return (
									<div key={a.user.id} className="contents">
										<div className="flex items-center gap-2 min-w-0">
											<UserAvatar user={a.user} size={22} />
											<span className="truncate">{a.user.name}</span>
										</div>
										<Tooltip
											arrow
											title={
												<div className="text-xs flex flex-col gap-0.5 min-w-44">
													{parts.map((p) => (
														<TipLine key={p.key} label={p.label} value={a[p.key]} />
													))}
													<TipLine label="Anotações" value={a.notes} />
												</div>
											}
										>
											<div
												className="h-4 flex gap-[2px]"
												style={{ width: `${(total / max) * 100}%`, minWidth: total ? 4 : 0 }}
											>
												{parts.map((p) =>
													a[p.key] > 0 ? (
														<div
															key={p.key}
															className="h-full rounded-sm"
															style={{ flex: a[p.key], background: p.color }}
														/>
													) : null,
												)}
											</div>
										</Tooltip>
										<span className="text-right font-semibold tabular-nums">{total}</span>
										<span className="text-right">
											{a.overdue > 0 ? (
												<span
													className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold text-white"
													style={{ background: tone.bad }}
												>
													<AlertTriangle size={12} aria-hidden /> {a.overdue}
												</span>
											) : (
												<span className="text-xs opacity-60">em dia</span>
											)}
										</span>
										<span className="text-right tabular-nums">{a.openDeals}</span>
									</div>
								);
							})}
						</div>
					</div>
				</>
			)}
		</Card>
	);
}
