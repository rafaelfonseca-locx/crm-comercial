import { LoadingContent } from "@/components/feedback/LoadingContent";
import { HEALTH_META, HEALTH_ORDER } from "@/features/growth/constants";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useGetClientsDashboardQuery } from "@/store/api/endpoints";
import type { ClientsDashboard } from "@/store/api/types";
import { formatCompactCurrency, formatCurrency, formatPercent } from "@/utils/formatters";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { Trophy } from "lucide-react";
import { Link } from "react-router";
import { useTone } from "./manager";
import { BarList, Card, Stat } from "./ui";

type Segment = ClientsDashboard["bySegment"][number];

/** Uma coluna da matriz de atratividade: barra na escala da própria coluna, com o melhor segmento em destaque. */
function MetricCell({
	value,
	max,
	text,
	best,
	color,
}: {
	value: number;
	max: number;
	text: string;
	best: boolean;
	color: string;
}) {
	return (
		<div className="flex items-center gap-2 min-w-0">
			<div className="flex-1 h-2.5 rounded bg-gray-500/10 overflow-hidden">
				<div className="h-full rounded" style={{ width: `${max ? (value / max) * 100 : 0}%`, background: color }} />
			</div>
			<span className={`w-[5.5rem] shrink-0 text-right tabular-nums whitespace-nowrap ${best ? "font-bold" : ""}`}>
				{text}
			</span>
		</div>
	);
}

/**
 * Atratividade por segmento: valor ganho, ticket médio, conversão e pipeline lado a lado, cada um com a sua
 * escala. O melhor de cada coluna fica em negrito; os segmentos vêm do mais ao menos atrativo (nota de 0 a 100).
 */
function AttractivenessCard({ segments }: { segments: Segment[] }) {
	const tone = useTone();
	const rows = segments.filter((s) => s.wonDeals > 0 || s.openDeals > 0);
	const max = {
		amount: Math.max(0, ...rows.map((s) => s.amount)),
		ticket: Math.max(0, ...rows.map((s) => (s.wonDeals ? s.avgTicket : 0))),
		rate: Math.max(0, ...rows.map((s) => s.winRate ?? 0)),
		open: Math.max(0, ...rows.map((s) => s.openAmount)),
	};
	const norm = (v: number, m: number) => (m ? v / m : 0);
	// Nota: receita e ticket pesam mais; conversão e pipeline mostram o potencial
	const score = (s: Segment) =>
		Math.round(
			100 *
				(0.35 * norm(s.amount, max.amount) +
					0.25 * norm(s.wonDeals ? s.avgTicket : 0, max.ticket) +
					0.25 * norm(s.winRate ?? 0, max.rate) +
					0.15 * norm(s.openAmount, max.open)),
		);
	const sorted = [...rows].sort((a, b) => score(b) - score(a));
	const best = sorted[0];
	const top = (pick: (s: Segment) => number) => rows.reduce((a, s) => (pick(s) > pick(a) ? s : a), rows[0]);
	const bestTicket = rows.length ? top((s) => (s.wonDeals ? s.avgTicket : 0)) : null;
	const bestRate = rows.length ? top((s) => s.winRate ?? 0) : null;
	return (
		<Card
			title="Atratividade por segmento"
			exportRows={() => ({
				columns: [
					{ key: "segment", label: "Segmento" },
					{ key: "score", label: "Nota (0 a 100)", type: "number" },
					{ key: "clients", label: "Clientes", type: "number" },
					{ key: "amount", label: "Valor ganho", type: "currency" },
					{ key: "avgTicket", label: "Ticket médio", type: "currency" },
					{ key: "winRate", label: "Conversão", type: "percent" },
					{ key: "openAmount", label: "Em andamento", type: "currency" },
					{ key: "topServiceByAmount", label: "Serviço que mais vende" },
				],
				rows: sorted.map((s) => ({ ...s, score: score(s) })),
			})}
		>
			{best && (
				<div className="flex items-start gap-2 text-sm">
					<Trophy size={18} className="text-amber-500 shrink-0 mt-0.5" aria-hidden />
					<span>
						Mais atrativo: <b>{best.segment}</b> ({formatCompactCurrency(best.amount)} ganho
						{best.winRate !== null && <>, conversão {formatPercent(best.winRate)}</>}
						{best.topServiceByAmount && <>, vende mais {best.topServiceByAmount}</>}).
						{bestTicket && bestTicket.segment !== best.segment && (
							<>
								{" "}
								Maior ticket: <b>{bestTicket.segment}</b>.
							</>
						)}
						{bestRate && bestRate.segment !== best.segment && bestRate.winRate !== null && (
							<>
								{" "}
								Melhor conversão: <b>{bestRate.segment}</b>.
							</>
						)}
					</span>
				</div>
			)}
			<div className="overflow-x-auto">
				<div className="grid grid-cols-[minmax(7rem,10rem)_3rem_repeat(4,minmax(10rem,1fr))] gap-x-5 gap-y-2.5 items-center text-sm min-w-[860px]">
					<span className="text-xs opacity-60">Segmento</span>
					<span className="text-xs opacity-60 text-right" title="Nota de 0 a 100 combinando as quatro medidas">
						Nota
					</span>
					<span className="text-xs opacity-60">Valor ganho</span>
					<span className="text-xs opacity-60">Ticket médio</span>
					<span className="text-xs opacity-60">Conversão</span>
					<span className="text-xs opacity-60">Em andamento</span>
					{sorted.map((s) => (
						<div key={s.segment} className="contents">
							<Tooltip
								arrow
								title={`${s.clients} cliente(s) · ${s.wonDeals} serviço(s) ganho(s)${s.topServiceByAmount ? ` · vende mais ${s.topServiceByAmount}` : ""}`}
							>
								<span className="truncate font-semibold">{s.segment}</span>
							</Tooltip>
							<span className="text-right font-bold tabular-nums">{score(s)}</span>
							<MetricCell
								value={s.amount}
								max={max.amount}
								text={formatCompactCurrency(s.amount)}
								best={s.amount === max.amount && max.amount > 0}
								color={tone.ok}
							/>
							<MetricCell
								value={s.wonDeals ? s.avgTicket : 0}
								max={max.ticket}
								text={s.wonDeals ? formatCompactCurrency(s.avgTicket) : "-"}
								best={!!s.wonDeals && s.avgTicket === max.ticket}
								color={tone.ok}
							/>
							<MetricCell
								value={s.winRate ?? 0}
								max={max.rate}
								text={s.winRate === null ? "-" : formatPercent(s.winRate)}
								best={s.winRate !== null && s.winRate === max.rate}
								color={tone.good}
							/>
							<MetricCell
								value={s.openAmount}
								max={max.open}
								text={formatCompactCurrency(s.openAmount)}
								best={s.openAmount === max.open && max.open > 0}
								color={tone.muted}
							/>
						</div>
					))}
				</div>
			</div>
			<Typography variant="caption" color="text.secondary">
				Nota = 35% valor ganho, 25% ticket médio, 25% conversão (ganhos ÷ ganhos + declinados) e 15% pipeline em
				andamento, cada um comparado ao melhor segmento. Empresas sem segmento aparecem como "Sem segmento".
			</Typography>
		</Card>
	);
}

/** Carteira de clientes (dentro do Gestor): números, serviços contratados, segmentos, atratividade e saúde. */
export function ClientsSection({ serviceId }: { serviceId?: number }) {
	const { data, isLoading } = useGetClientsDashboardQuery({ serviceId });
	const [measure, setMeasure] = usePersistentState<"amount" | "deals">("comercial.clients.serviceMeasure", "amount");
	const d = data?.data;
	if (isLoading || !d) return <LoadingContent />;
	if (!d.totals.wonDeals && !d.bySegment.length) return null;
	const segments = d.bySegment.filter((s) => s.wonDeals > 0).sort((a, b) => b.amount - a.amount);
	const services = [...d.byService].sort((a, b) => (measure === "amount" ? b.amount - a.amount : b.deals - a.deals));
	const health = HEALTH_ORDER.map((h) => ({ health: h, count: d.byHealth.find((x) => x.health === h)?.count ?? 0 }))
		.concat([{ health: null as never, count: d.byHealth.find((x) => x.health === null)?.count ?? 0 }])
		.filter((h) => h.count > 0);
	const healthTotal = health.reduce((a, h) => a + h.count, 0);
	const label = (h: (typeof health)[number]) => (h.health ? HEALTH_META[h.health].label : "Sem avaliação");
	const color = (h: (typeof health)[number]) => (h.health ? HEALTH_META[h.health].color : "#9aa3ad");
	return (
		<div className="flex flex-col gap-4">
			<Typography variant="h6" className="font-bold pt-2">
				Carteira de clientes
			</Typography>
			<div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
				<Stat
					label="Clientes"
					value={<Link to="/carteira">{d.totals.clients}</Link>}
					hint={`${d.totals.wonDeals} serviço(s) contratado(s)`}
				/>
				<Stat label="Valor contratado" value={formatCurrency(d.totals.amount)} />
				<Stat label="Ticket médio" value={formatCurrency(d.totals.avgTicket)} hint="Por serviço contratado" />
				<Stat
					label="Expansão em andamento"
					value={formatCurrency(d.totals.expansionAmount)}
					hint={`${d.totals.expansionDeals} novo(s) negócio(s) com clientes`}
				/>
			</div>
			<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
				<Card
					title="Serviços contratados"
					exportRows={() => ({
						columns: [
							{ key: "service", label: "Serviço" },
							{ key: "clients", label: "Clientes", type: "number" },
							{ key: "deals", label: "Contratos", type: "number" },
							{ key: "amount", label: "Valor", type: "currency" },
						],
						rows: d.byService,
					})}
					action={
						<ToggleButtonGroup size="small" exclusive value={measure} onChange={(_e, v) => v && setMeasure(v)}>
							<ToggleButton value="amount">R$</ToggleButton>
							<ToggleButton value="deals">Qtd.</ToggleButton>
						</ToggleButtonGroup>
					}
				>
					<BarList
						items={services.slice(0, 12)}
						keyOf={(s) => s.service}
						label={(s) => <span title={s.service}>{s.service}</span>}
						value={(s) => (measure === "amount" ? s.amount : s.deals)}
						text={(s) =>
							measure === "amount" ? (
								<>
									<b>{formatCompactCurrency(s.amount)}</b> <span className="opacity-60 text-xs">({s.deals})</span>
								</>
							) : (
								<b>{s.deals}</b>
							)
						}
						empty="Nenhum serviço contratado"
					/>
					{services.length > 12 && (
						<Typography variant="caption" color="text.secondary">
							Mostrando os 12 maiores de {services.length}. Exporte para ver todos.
						</Typography>
					)}
				</Card>
				<Card
					title="Valor contratado por segmento"
					exportRows={() => ({
						columns: [
							{ key: "segment", label: "Segmento" },
							{ key: "clients", label: "Clientes", type: "number" },
							{ key: "amount", label: "Valor", type: "currency" },
						],
						rows: segments,
					})}
				>
					<BarList
						items={segments.slice(0, 12)}
						keyOf={(s) => s.segment}
						label={(s) => s.segment}
						value={(s) => s.amount}
						text={(s) => (
							<>
								<b>{formatCompactCurrency(s.amount)}</b>{" "}
								<span className="opacity-60 text-xs">({s.clients} cliente(s))</span>
							</>
						)}
						empty="Nenhum segmento com cliente"
					/>
				</Card>
			</div>
			<AttractivenessCard segments={d.bySegment} />
			{healthTotal > 0 && (
				<Card title="Saúde da carteira">
					<div className="flex h-6 rounded overflow-hidden gap-[2px]">
						{health.map((h) => (
							<Tooltip key={label(h)} arrow title={`${label(h)}: ${h.count} (${formatPercent(h.count / healthTotal)})`}>
								<div className="h-full" style={{ flex: h.count, background: color(h) }} />
							</Tooltip>
						))}
					</div>
					<div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
						{health.map((h) => (
							<span key={label(h)} className="flex items-center gap-1.5">
								<span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: color(h) }} aria-hidden />
								{label(h)}: <b>{h.count}</b>
								<span className="opacity-60 text-xs">({formatPercent(h.count / healthTotal)})</span>
							</span>
						))}
					</div>
				</Card>
			)}
		</div>
	);
}
