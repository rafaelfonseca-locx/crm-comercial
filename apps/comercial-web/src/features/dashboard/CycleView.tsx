import { LoadingContent } from "@/components/feedback/LoadingContent";
import { EmptyState } from "@/components/ui/EmptyState";
import { STAGE_META, STAGE_ORDER } from "@/features/deals/constants";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useGetCycleDashboardQuery } from "@/store/api/endpoints";
import type { CycleGroup, DealStage } from "@/store/api/types";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { Clock } from "lucide-react";
import { PeriodPicker, periodLabel } from "./period";
import { Card, Key } from "./ui";

type By = "byOwner" | "bySegment" | "byService";
const BY_LABELS: Record<By, string> = { byOwner: "Executivo", bySegment: "Segmento", byService: "Serviço" };
const MIN_SAMPLES = 3;

const stageDays = (g: CycleGroup, s: DealStage) => g.byStage[s]?.avg ?? 0;
const total = (g: CycleGroup) => STAGE_ORDER.reduce((a, s) => a + stageDays(g, s), 0);
const d0 = (v: number | null | undefined) => (v === null || v === undefined ? "-" : `${Math.round(v)} d`);

/**
 * Lead time do ciclo de venda num gráfico só: cada linha é a média da empresa ou um executivo, segmento ou
 * serviço; a barra soma os dias médios em cada etapa (cor da etapa). A linha tracejada é a média da empresa,
 * então quem passa dela demora mais que o normal, e a cor mostra em que etapa.
 */
export function LeadTimeCard({ ownerId, serviceId }: { ownerId?: string; serviceId?: number }) {
	const [period, setPeriod] = usePersistentState("comercial.dashboard.cyclePeriod", "365");
	const [by, setBy] = usePersistentState<By>("comercial.dashboard.cycleBy", "byOwner");
	const { data, isLoading } = useGetCycleDashboardQuery({ period, ownerId, serviceId });
	const d = data?.data;
	const overall = d?.overall ?? null;
	const groups = (d?.[by] ?? [])
		.filter((g) => STAGE_ORDER.some((s) => g.byStage[s]?.samples))
		.sort((a, b) => total(b) - total(a))
		.slice(0, 12);
	const rows = overall ? [{ ...overall, name: "Média da empresa" }, ...groups] : groups;
	const max = Math.max(1, ...rows.map(total));
	const avg = overall ? total(overall) : 0;
	const slowest = overall?.slowestStage ?? null;
	const slowGroup = groups.find((g) => g.won.samples >= MIN_SAMPLES && total(g) > avg * 1.15);
	return (
		<Card
			title={`Lead time do ciclo de venda (${periodLabel(period)})`}
			exportRows={() => ({
				columns: [
					{ key: "name", label: BY_LABELS[by] },
					...STAGE_ORDER.map((s) => ({ key: s, label: `${STAGE_META[s].label} (dias)`, type: "number" as const })),
					{ key: "total", label: "Soma das etapas (dias)", type: "number" },
					{ key: "won", label: "Criação até o ganho (dias)", type: "number" },
					{ key: "wonSamples", label: "Ganhos", type: "number" },
					{ key: "lost", label: "Criação até a perda (dias)", type: "number" },
				],
				rows: rows.map((g) => ({
					name: g.name,
					...Object.fromEntries(STAGE_ORDER.map((s) => [s, g.byStage[s]?.avg ?? null])),
					total: Math.round(total(g) * 10) / 10,
					won: g.won.avg,
					wonSamples: g.won.samples,
					lost: g.lost.avg,
				})),
			})}
			action={
				<div className="flex items-center gap-2 flex-wrap">
					<ToggleButtonGroup size="small" exclusive value={by} onChange={(_e, v) => v && setBy(v)} aria-label="Ver por">
						{(Object.keys(BY_LABELS) as By[]).map((k) => (
							<ToggleButton key={k} value={k}>
								{BY_LABELS[k]}
							</ToggleButton>
						))}
					</ToggleButtonGroup>
					<PeriodPicker value={period} onChange={setPeriod} className="w-44" />
				</div>
			}
		>
			{isLoading || !d ? (
				<LoadingContent />
			) : !rows.length ? (
				<EmptyState compact title="Sem negócios com etapas registradas no período" />
			) : (
				<>
					<div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
						{overall && (
							<span>
								Do lead ao ganho: <b>{d0(overall.won.avg)}</b> em média
								<span className="opacity-70">
									{" "}
									(mediana {d0(overall.won.median)}, {overall.won.samples} ganho(s))
								</span>
							</span>
						)}
						{overall?.lost.samples ? (
							<span>
								Até a perda: <b>{d0(overall.lost.avg)}</b>
							</span>
						) : null}
						{slowest && (
							<span className="inline-flex items-center gap-1">
								<Clock size={15} className="text-amber-600" aria-hidden />
								Etapa mais lenta: <b>{STAGE_META[slowest].label}</b> ({d0(overall?.byStage[slowest]?.avg)})
							</span>
						)}
						{slowGroup && (
							<span>
								Mais demorado: <b>{slowGroup.name}</b>, {d0(total(slowGroup))} contra {d0(avg)} da média
							</span>
						)}
					</div>
					<div className="flex flex-wrap gap-4">
						{STAGE_ORDER.map((s) => (
							<Key key={s} color={STAGE_META[s].color}>
								{STAGE_META[s].label}
							</Key>
						))}
						<span className="inline-flex items-center gap-1.5 text-xs">
							<span className="inline-block w-4 border-t-2 border-dashed border-gray-500" aria-hidden />
							Média da empresa
						</span>
					</div>
					<div className="overflow-x-auto">
						<div className="grid grid-cols-[minmax(8rem,12rem)_minmax(12rem,1fr)_7.5rem] gap-x-3 gap-y-2 items-center text-sm min-w-[520px]">
							{rows.map((g, i) => {
								const t = total(g);
								const few = i > 0 && g.won.samples < MIN_SAMPLES;
								return (
									<div key={`${i}-${g.name}`} className="contents">
										<span className={`truncate ${i === 0 ? "font-bold" : ""}`} title={g.name}>
											{g.name}
										</span>
										<div className="relative h-6">
											<div
												className="h-full flex gap-[2px]"
												style={{ width: `${(t / max) * 100}%`, opacity: few ? 0.45 : 1 }}
											>
												{STAGE_ORDER.map((s) => {
													const v = stageDays(g, s);
													if (!v) return null;
													return (
														<Tooltip
															key={s}
															arrow
															title={`${STAGE_META[s].label}: ${v.toFixed(1)} dias em média (mediana ${d0(g.byStage[s].median)}, ${g.byStage[s].samples} passagem(ns))`}
														>
															<div className="h-full rounded-sm" style={{ flex: v, background: STAGE_META[s].color }} />
														</Tooltip>
													);
												})}
											</div>
											{avg > 0 && (
												<div
													className="absolute -top-1 -bottom-1 border-l-2 border-dashed border-gray-500 pointer-events-none"
													style={{ left: `${(avg / max) * 100}%` }}
													aria-hidden
												/>
											)}
										</div>
										<span className="text-right whitespace-nowrap tabular-nums">
											<b>{d0(t)}</b>
											<span className="text-xs opacity-60">
												{" "}
												· {g.won.samples} ganho{g.won.samples === 1 ? "" : "s"}
											</span>
										</span>
									</div>
								);
							})}
						</div>
					</div>
					<Typography variant="caption" color="text.secondary">
						A barra soma a média de dias em cada etapa (passe o mouse para ver cada uma). Linhas claras têm menos de{" "}
						{MIN_SAMPLES} ganhos e servem só de referência.
					</Typography>
				</>
			)}
		</Card>
	);
}
