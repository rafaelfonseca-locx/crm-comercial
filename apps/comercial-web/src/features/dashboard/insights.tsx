import { LoadingContent } from "@/components/feedback/LoadingContent";
import { EmptyState } from "@/components/ui/EmptyState";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { formatMonth } from "@/features/deals/components";
import { DECLINE_LABELS, STAGE_META } from "@/features/deals/constants";
import { INVESTMENT_KIND_LABELS } from "@/features/investments/InvestmentsCard";
import { useGetServicesDashboardQuery } from "@/store/api/endpoints";
import {
	useGetAcquisitionQuery,
	useGetConcentrationQuery,
	useGetCoverageQuery,
	useGetForecastQuery,
	useGetHandoffStatsQuery,
	useGetHygieneQuery,
	useGetLossesQuery,
	useGetSlaQuery,
} from "@/store/api/insightsApi";
import type {
	DeclineReason,
	HygieneDeal,
	InsightDeal,
	InvestmentKind,
	LossRow,
	ManagerDashboard,
	RevenueParts,
	SlaGroup,
} from "@/store/api/types";
import { formatCompactCurrency, formatCurrency, formatPercent, formatShortDate } from "@/utils/formatters";
import Chip from "@mui/material/Chip";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { BarChart } from "@mui/x-charts/BarChart";
import type { ReactNode } from "react";
import { useState } from "react";
import { Link } from "react-router";
import { useTone } from "./manager";
import { BarList, Card, DEAL_COLUMNS, DealLink, Key, SimpleList, dealRow } from "./ui";

// ---------------------------------------------------------------- Peças comuns

/** Seção do painel: título numerado da lista de requisitos e uma frase do porquê. */
export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
	return (
		<section className="flex flex-col gap-3">
			<div className="border-b border-gray-500/20 pb-1">
				<Typography variant="h6" className="font-bold">
					{title}
				</Typography>
				{hint && (
					<Typography variant="body2" color="text.secondary">
						{hint}
					</Typography>
				)}
			</div>
			{children}
		</section>
	);
}

/** Número em destaque dentro de um cartão (sem cartão em volta, para não empilhar bordas). */
export function Figure({
	label,
	value,
	hint,
	tone,
}: {
	label: string;
	value: ReactNode;
	hint?: ReactNode;
	tone?: string;
}) {
	return (
		<div className="min-w-0">
			<div className="text-xs uppercase tracking-wide opacity-70">{label}</div>
			<div className="text-2xl font-bold tabular-nums" style={tone ? { color: tone } : undefined}>
				{value}
			</div>
			{hint && <div className="text-xs opacity-80">{hint}</div>}
		</div>
	);
}

const REVENUE_LABELS: Record<keyof RevenueParts, string> = {
	recurring: "Recorrente",
	delivery: "Por entrega",
	successFee: "Success fee (potencial)",
};
const REVENUE_COLORS: Record<keyof RevenueParts, string> = {
	recurring: "#257de0",
	delivery: "#0aac23",
	successFee: "#f2a600",
};
const certain = (p: RevenueParts) => p.recurring + p.delivery;
const hours = (h: number | null) => (h === null ? "-" : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} d`);
const days = (d: number | null) => (d === null ? "-" : `${Math.round(d)} d`);
const ratio = (r: number | null) => (r === null ? "-" : `${r.toFixed(1).replace(".", ",")}x`);

function DealRows({
	deals,
	right,
	empty,
}: { deals: InsightDeal[]; right: (d: InsightDeal) => ReactNode; empty: string }) {
	return (
		<SimpleList
			items={deals}
			empty={empty}
			render={(d) => (
				<div key={d.id} className="py-2 text-sm flex justify-between items-center gap-2">
					<span className="flex items-center gap-2 min-w-0">
						{d.owner && <UserAvatar user={d.owner} size={20} />}
						<span className="truncate">
							<DealLink deal={d} />
						</span>
					</span>
					<span className="text-xs whitespace-nowrap text-right">{right(d)}</span>
				</div>
			)}
		/>
	);
}

// ---------------------------------------------------------------- Gestor: esforço por vendedor

/** Reuniões agendadas x realizadas x no-show e propostas enviadas, por vendedor. */
export function EffortCard({ data, label }: { data: ManagerDashboard; label: string }) {
	const tone = useTone();
	const rows = data.activitiesByUser.map((a) => {
		const m = data.meetingsByUser.find((x) => x.user.id === a.user.id);
		return {
			user: a.user,
			scheduled: m?.total ?? 0,
			held: m?.held ?? 0,
			noShow: m?.noShow ?? 0,
			notHeld: m?.notHeld ?? 0,
			proposals: a.proposalsSent ?? 0,
			accepted: a.proposalsAccepted ?? 0,
			contacts: a.calls + a.followUps,
		};
	});
	for (const m of data.meetingsByUser)
		if (!rows.some((r) => r.user.id === m.user.id))
			rows.push({
				user: m.user,
				scheduled: m.total,
				held: m.held,
				noShow: m.noShow ?? 0,
				notHeld: m.notHeld,
				proposals: 0,
				accepted: 0,
				contacts: 0,
			});
	rows.sort((a, b) => b.held - a.held || b.proposals - a.proposals);
	return (
		<Card
			title={`Esforço por vendedor ${label}`}
			exportRows={() => ({
				columns: [
					{ key: "name", label: "Vendedor" },
					{ key: "scheduled", label: "Reuniões agendadas", type: "number" },
					{ key: "held", label: "Realizadas", type: "number" },
					{ key: "noShow", label: "No-show", type: "number" },
					{ key: "notHeld", label: "Não realizadas", type: "number" },
					{ key: "proposals", label: "Propostas enviadas", type: "number" },
					{ key: "accepted", label: "Propostas aceitas", type: "number" },
					{ key: "contacts", label: "Contatos e FUPs", type: "number" },
				],
				rows: rows.map((r) => ({ ...r, name: r.user.name })),
			})}
		>
			{!rows.length ? (
				<EmptyState compact title="Nenhuma atividade no período" />
			) : (
				<div className="overflow-x-auto">
					<table className="w-full text-sm min-w-[560px]">
						<thead>
							<tr className="text-xs opacity-70 text-right">
								<th className="text-left py-1 font-normal">Vendedor</th>
								<th className="py-1 font-normal">Agendadas</th>
								<th className="py-1 font-normal">
									<Key color={tone.good}>Realizadas</Key>
								</th>
								<th className="py-1 font-normal">
									<Key color={tone.warn}>No-show</Key>
								</th>
								<th className="py-1 font-normal">Propostas</th>
								<th className="py-1 font-normal">Contatos e FUPs</th>
							</tr>
						</thead>
						<tbody>
							{rows.map((r) => (
								<tr key={r.user.id} className="border-t border-gray-500/15 text-right tabular-nums">
									<td className="py-1.5 text-left">
										<span className="flex items-center gap-2">
											<UserAvatar user={r.user} size={20} />
											{r.user.name}
										</span>
									</td>
									<td>{r.scheduled}</td>
									<td>
										<b>{r.held}</b>
										{r.scheduled > 0 && (
											<span className="opacity-60 text-xs"> ({formatPercent(r.held / r.scheduled)})</span>
										)}
									</td>
									<td style={r.noShow ? { color: tone.warn } : undefined}>{r.noShow}</td>
									<td>
										{r.proposals}
										{r.accepted > 0 && <span className="opacity-60 text-xs"> ({r.accepted} aceita(s))</span>}
									</td>
									<td>{r.contacts}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
		</Card>
	);
}

/** Origem dos leads e taxa de conversão por canal: o que realmente gera venda. */
export function ChannelConversionCard({ data, label }: { data: ManagerDashboard; label: string }) {
	const rows = data.bySource;
	return (
		<Card
			title={`Origem dos leads e conversão ${label}`}
			exportRows={() => ({
				columns: [
					{ key: "source", label: "Origem" },
					{ key: "created", label: "Leads", type: "number" },
					{ key: "won", label: "Ganhos", type: "number" },
					{ key: "declined", label: "Perdidos", type: "number" },
					{ key: "rate", label: "Taxa de ganho", type: "percent" },
					{ key: "wonAmount", label: "Valor ganho", type: "currency" },
				],
				rows,
			})}
		>
			<BarList
				items={rows.slice(0, 12)}
				keyOf={(r) => r.source}
				label={(r) => <span title={r.source}>{r.source}</span>}
				value={(r) => r.created}
				text={(r) => (
					<>
						<b>{r.created}</b> lead(s) · {r.won} ganho(s){" "}
						<span className="opacity-70 text-xs">
							· {r.rate === null ? "sem encerrados" : `${formatPercent(r.rate)} de ganho`} ·{" "}
							{formatCompactCurrency(r.wonAmount)}
						</span>
					</>
				)}
				empty="Nenhum lead no período"
			/>
			<Typography variant="caption" color="text.secondary">
				Taxa de ganho = ganhos ÷ (ganhos + perdidos) dos leads que chegaram no período.
			</Typography>
		</Card>
	);
}

// ---------------------------------------------------------------- SLA de resposta e tempo até a primeira reunião

function SlaTable({ rows, targetHours }: { rows: SlaGroup[]; targetHours: number }) {
	const tone = useTone();
	return (
		<div className="overflow-x-auto">
			<table className="w-full text-sm min-w-[520px]">
				<thead>
					<tr className="text-xs opacity-70 text-right">
						<th className="text-left py-1 font-normal" />
						<th className="py-1 font-normal">Leads</th>
						<th className="py-1 font-normal">1º contato (mediana)</th>
						<th className="py-1 font-normal">No SLA</th>
						<th className="py-1 font-normal">Até a 1ª reunião</th>
						<th className="py-1 font-normal">Viram reunião</th>
					</tr>
				</thead>
				<tbody>
					{rows.map((r) => (
						<tr key={r.name} className="border-t border-gray-500/15 text-right tabular-nums">
							<td className="py-1.5 text-left truncate max-w-[12rem]">{r.name}</td>
							<td>{r.leads}</td>
							<td style={(r.medianResponseHours ?? 0) > targetHours ? { color: tone.bad } : undefined}>
								{hours(r.medianResponseHours)}
							</td>
							<td>{formatPercent(r.withinSla)}</td>
							<td>{days(r.medianDaysToMeeting)}</td>
							<td>{formatPercent(r.meetingRate)}</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

export function SlaCard({
	period,
	label,
	ownerId,
	serviceId,
}: { period: string; label: string; ownerId?: string; serviceId?: number }) {
	const tone = useTone();
	const [by, setBy] = useState<"byOwner" | "byChannel" | "byService">("byOwner");
	const { data, isLoading } = useGetSlaQuery({ period, ownerId, serviceId });
	const d = data?.data;
	return (
		<Card
			title={`SLA de resposta e tempo até a 1ª reunião ${label}`}
			action={
				<ToggleButtonGroup size="small" exclusive value={by} onChange={(_e, v) => v && setBy(v)}>
					<ToggleButton value="byOwner">Vendedor</ToggleButton>
					<ToggleButton value="byChannel">Canal</ToggleButton>
					<ToggleButton value="byService">Serviço</ToggleButton>
				</ToggleButtonGroup>
			}
			exportRows={() => ({
				columns: [
					{ key: "name", label: "Grupo" },
					{ key: "leads", label: "Leads", type: "number" },
					{ key: "medianResponseHours", label: "Horas até o 1º contato (mediana)", type: "number" },
					{ key: "withinSla", label: "No SLA", type: "percent" },
					{ key: "medianDaysToMeeting", label: "Dias até a 1ª reunião (mediana)", type: "number" },
					{ key: "meetingRate", label: "Viram reunião", type: "percent" },
				],
				rows: d?.[by] ?? [],
			})}
		>
			{isLoading || !d ? (
				<LoadingContent />
			) : !d.total.leads ? (
				<EmptyState compact title="Nenhum lead no período" />
			) : (
				<>
					<div className="grid gap-4 grid-cols-2 md:grid-cols-4">
						<Figure
							label="1º contato (mediana)"
							value={hours(d.total.medianResponseHours)}
							hint={`Meta: até ${d.targetHours} h`}
							tone={(d.total.medianResponseHours ?? 0) > d.targetHours ? tone.bad : tone.good}
						/>
						<Figure
							label="Respondidos no SLA"
							value={formatPercent(d.total.withinSla)}
							hint={`${d.total.responded} de ${d.total.leads} com contato`}
						/>
						<Figure
							label="Até a 1ª reunião (mediana)"
							value={days(d.total.medianDaysToMeeting)}
							hint={`Meta: até ${d.targetDays} dias · ${formatPercent(d.total.meetingWithinTarget)} no prazo`}
						/>
						<Figure
							label="Leads que viram reunião"
							value={formatPercent(d.total.meetingRate)}
							hint={`${d.total.withMeeting} reunião(ões)`}
						/>
					</div>
					<SlaTable rows={d[by]} targetHours={d.targetHours} />
					{d.breached.length > 0 && (
						<div>
							<Typography variant="caption" color="error" className="font-semibold">
								Esperando o primeiro contato além do SLA ({d.breached.length})
							</Typography>
							<DealRows
								deals={d.breached
									.map((b) => b.deal)
									.filter((x): x is InsightDeal => !!x)
									.slice(0, 8)}
								right={(deal) => `${hours(d.breached.find((b) => b.id === deal.id)?.hoursWaiting ?? null)} esperando`}
								empty=""
							/>
						</div>
					)}
					<Typography variant="caption" color="text.secondary">
						Primeiro contato = primeira ligação, e-mail, WhatsApp, FUP ou reunião registrada como feita. As metas ficam
						em Configurações › SLA do lead.
					</Typography>
				</>
			)}
		</Card>
	);
}

// ---------------------------------------------------------------- Higiene dos dados

const HYGIENE_LABELS = {
	noNextStep: "Sem próximo passo",
	noAmount: "Sem valor",
	noExpectedMonth: "Sem mês previsto",
	stalled: "Parados além do prazo",
} as const;
type HygieneKey = keyof typeof HYGIENE_LABELS;

export function HygieneCard({
	ownerId,
	serviceId,
	showOwners = true,
}: { ownerId?: string; serviceId?: number; showOwners?: boolean }) {
	const tone = useTone();
	const [open, setOpen] = useState<HygieneKey>("noNextStep");
	const { data, isLoading } = useGetHygieneQuery({ ownerId, serviceId });
	const d = data?.data;
	const color = (v: number | null) => (v === null ? undefined : v > 0.3 ? tone.bad : v > 0.1 ? tone.warn : tone.good);
	return (
		<Card
			title="Higiene dos dados"
			exportRows={() => ({
				columns: [...DEAL_COLUMNS, { key: "problem", label: "Problema" }, { key: "link", label: "Link" }],
				rows: (Object.keys(HYGIENE_LABELS) as HygieneKey[]).flatMap((k) =>
					(d?.lists[k] ?? []).map((deal) => ({ ...dealRow(deal), problem: HYGIENE_LABELS[k] })),
				),
			})}
		>
			{isLoading || !d ? (
				<LoadingContent />
			) : !d.total.open ? (
				<EmptyState compact title="Nenhum negócio em andamento" />
			) : (
				<>
					<div className="grid gap-2 grid-cols-2 md:grid-cols-5">
						<Figure
							label="Pipeline limpo"
							value={formatPercent(d.total.clean)}
							hint={`${d.total.open} em andamento`}
							tone={color(d.total.clean === null ? null : 1 - d.total.clean)}
						/>
						{(Object.keys(HYGIENE_LABELS) as HygieneKey[]).map((k) => (
							<button
								type="button"
								key={k}
								onClick={() => setOpen(k)}
								className={`text-left rounded-lg px-3 py-2 border hover:bg-gray-500/10 ${open === k ? "border-current" : "border-gray-500/20"}`}
							>
								<div className="text-xs uppercase tracking-wide opacity-70">{HYGIENE_LABELS[k]}</div>
								<div className="text-2xl font-bold tabular-nums" style={{ color: color(d.total[k]) }}>
									{formatPercent(d.total[k])}
								</div>
								<div className="text-xs opacity-70">{d.lists[k].length} negócio(s)</div>
							</button>
						))}
					</div>
					<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
						<div className="min-w-0">
							<Typography variant="caption" color="text.secondary">
								{HYGIENE_LABELS[open]} (maiores valores primeiro)
							</Typography>
							<DealRows
								deals={d.lists[open].slice(0, 10)}
								right={(deal) => {
									const h = deal as HygieneDeal;
									return open === "stalled"
										? `${h.daysInStage} d em ${STAGE_META[h.stage].label}`
										: formatCompactCurrency(h.amount);
								}}
								empty="Nada aqui"
							/>
						</div>
						{showOwners && d.byOwner.length > 1 && (
							<div className="min-w-0 overflow-x-auto">
								<Typography variant="caption" color="text.secondary">
									Por vendedor
								</Typography>
								<table className="w-full text-sm">
									<thead>
										<tr className="text-xs opacity-70 text-right">
											<th className="text-left font-normal py-1" />
											<th className="font-normal">Abertos</th>
											<th className="font-normal">Sem passo</th>
											<th className="font-normal">Sem valor</th>
											<th className="font-normal">Sem mês</th>
											<th className="font-normal">Parados</th>
										</tr>
									</thead>
									<tbody>
										{d.byOwner.map((o) => (
											<tr key={o.ownerId ?? "none"} className="border-t border-gray-500/15 text-right tabular-nums">
												<td className="text-left py-1.5 truncate max-w-[9rem]">{o.user?.name ?? "Sem responsável"}</td>
												<td>{o.open}</td>
												{(Object.keys(HYGIENE_LABELS) as HygieneKey[]).map((k) => (
													<td key={k} style={{ color: color(o[k]) }}>
														{formatPercent(o[k])}
													</td>
												))}
											</tr>
										))}
									</tbody>
								</table>
							</div>
						)}
					</div>
					{d.wonWithoutHandoff.length > 0 && (
						<Typography variant="body2" color="warning.main">
							{d.wonWithoutHandoff.length} venda(s) dos últimos 12 meses sem registro de handoff para a operação.
						</Typography>
					)}
				</>
			)}
		</Card>
	);
}

// ---------------------------------------------------------------- Motivos de perda por produto, segmento e vendedor

export function LossesCard({ period, label, serviceId }: { period: string; label: string; serviceId?: number }) {
	const [by, setBy] = useState<"byService" | "bySegment" | "byOwner">("byService");
	const { data, isLoading } = useGetLossesQuery({ period, serviceId });
	const d = data?.data;
	const reasons = d?.reasons.map((r) => r.reason) ?? [];
	const reasonLabel = (r: string) => (r === "NONE" ? "Não informado" : DECLINE_LABELS[r as DeclineReason]);
	return (
		<Card
			title={`Motivos de perda ${label}`}
			action={
				<ToggleButtonGroup size="small" exclusive value={by} onChange={(_e, v) => v && setBy(v)}>
					<ToggleButton value="byService">Produto</ToggleButton>
					<ToggleButton value="bySegment">Segmento</ToggleButton>
					<ToggleButton value="byOwner">Vendedor</ToggleButton>
				</ToggleButtonGroup>
			}
			exportRows={() => ({
				columns: [
					{ key: "name", label: "Grupo" },
					{ key: "total", label: "Perdidos", type: "number" },
					...reasons.map((r) => ({ key: r, label: reasonLabel(r), type: "number" as const })),
				],
				rows: (d?.[by] ?? []).map((row: LossRow) => ({ name: row.name, total: row.total, ...row.reasons })),
			})}
		>
			{isLoading || !d ? (
				<LoadingContent />
			) : !d.total ? (
				<EmptyState compact title="Nenhum negócio perdido no período" />
			) : (
				<div className="grid gap-4 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
					<BarList
						items={d.reasons}
						keyOf={(r) => r.reason}
						label={(r) => reasonLabel(r.reason)}
						value={(r) => r.count}
						color={(r) => (r.reason === "NONE" ? "#9aa3ad" : "#ec4647")}
						text={(r) => (
							<>
								<b>{r.count}</b> <span className="opacity-60 text-xs">({formatPercent(r.count / d.total)})</span>
							</>
						)}
						empty=""
					/>
					<div className="overflow-x-auto">
						<table className="w-full text-sm">
							<thead>
								<tr className="text-xs opacity-70 text-right">
									<th className="text-left font-normal py-1" />
									<th className="font-normal">Total</th>
									{reasons.slice(0, 5).map((r) => (
										<th key={r} className="font-normal max-w-[6rem]">
											{reasonLabel(r)}
										</th>
									))}
								</tr>
							</thead>
							<tbody>
								{d[by].slice(0, 12).map((row) => (
									<tr key={row.name} className="border-t border-gray-500/15 text-right tabular-nums">
										<td className="text-left py-1.5 truncate max-w-[10rem]">{row.name}</td>
										<td className="font-semibold">{row.total}</td>
										{reasons.slice(0, 5).map((r) => {
											const v = row.reasons[r] ?? 0;
											return (
												<td
													key={r}
													style={{
														background: v ? `rgba(236,70,71,${Math.min(0.45, (v / row.total) * 0.6)})` : undefined,
													}}
												>
													{v || ""}
												</td>
											);
										})}
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</div>
			)}
		</Card>
	);
}

// ---------------------------------------------------------------- Forecast ponderado (compromisso, ponderado, bruto)

/**
 * Forecast em três leituras lado a lado para os próximos 3, 6 e 12 meses: compromisso (em Contrato),
 * ponderado (valor x chance da etapa) e bruto (tudo o que está previsto). Success fee fica à parte.
 */
export function ForecastCard({
	ownerId,
	serviceId,
	title = "Forecast ponderado por etapa",
}: { ownerId?: string; serviceId?: number; title?: string }) {
	const tone = useTone();
	const { data, isLoading } = useGetForecastQuery({ ownerId, serviceId });
	const d = data?.data;
	return (
		<Card
			title={title}
			exportRows={() => ({
				columns: [
					{ key: "month", label: "Mês" },
					{ key: "goal", label: "Meta", type: "currency" },
					{ key: "committed", label: "Compromisso (recorrente + entrega)", type: "currency" },
					{ key: "weighted", label: "Ponderado (recorrente + entrega)", type: "currency" },
					{ key: "gross", label: "Bruto (recorrente + entrega)", type: "currency" },
					{ key: "successFee", label: "Success fee ponderado (potencial)", type: "currency" },
					{ key: "contracted", label: "Recorrente já contratada", type: "currency" },
				],
				rows: (d?.months ?? []).map((m) => ({
					month: formatMonth(m.month),
					goal: m.goal,
					committed: certain(m.committed),
					weighted: certain(m.weighted),
					gross: certain(m.gross),
					successFee: m.weighted.successFee,
					contracted: m.contracted,
				})),
			})}
		>
			{isLoading || !d ? (
				<LoadingContent />
			) : (
				<>
					<div className="overflow-x-auto">
						<table className="w-full text-sm min-w-[560px]">
							<thead>
								<tr className="text-xs opacity-70 text-right">
									<th className="text-left font-normal py-1">Próximos</th>
									<th className="font-normal" title="Negócios em Contrato, sem ponderar">
										Compromisso
									</th>
									<th className="font-normal" title="Valor x chance da etapa">
										Ponderado
									</th>
									<th className="font-normal" title="Tudo o que está previsto para o período">
										Bruto
									</th>
									<th className="font-normal">Meta</th>
									<th className="font-normal" title="Success fee ponderado: potencial, não receita certa">
										Success fee
									</th>
								</tr>
							</thead>
							<tbody>
								{d.horizons.map((h) => (
									<tr key={h.months} className="border-t border-gray-500/15 text-right tabular-nums">
										<td className="text-left py-2 font-semibold">{h.months} meses</td>
										<td>{formatCompactCurrency(certain(h.committed))}</td>
										<td className="font-bold">
											{formatCompactCurrency(certain(h.weighted))}
											{h.goal > 0 && (
												<span
													className="block text-xs font-normal"
													style={{ color: certain(h.weighted) >= h.goal ? tone.good : tone.bad }}
												>
													{formatPercent(certain(h.weighted) / h.goal)} da meta
												</span>
											)}
										</td>
										<td>{formatCompactCurrency(certain(h.gross))}</td>
										<td>{h.goal ? formatCompactCurrency(h.goal) : "-"}</td>
										<td style={{ color: REVENUE_COLORS.successFee }}>{formatCompactCurrency(h.weighted.successFee)}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<div className="min-w-0">
						<Typography variant="caption" color="text.secondary">
							Ponderado por mês, por tipo de receita (a recorrente já contratada aparece em cinza)
						</Typography>
						<BarChart
							height={220}
							margin={{ top: 10, right: 10, bottom: 30, left: 56 }}
							xAxis={[
								{
									scaleType: "band",
									data: d.months.map((m) => formatMonth(m.month)),
									tickLabelStyle: { fontSize: 11 },
								},
							]}
							yAxis={[{ valueFormatter: (v: number) => formatCompactCurrency(v), tickLabelStyle: { fontSize: 11 } }]}
							series={[
								{
									data: d.months.map((m) => m.contracted),
									label: "Recorrente já contratada",
									stack: "c",
									color: tone.muted,
									valueFormatter: (v) => formatCurrency(v ?? 0),
								},
								{
									data: d.months.map((m) => m.weighted.recurring),
									label: REVENUE_LABELS.recurring,
									stack: "c",
									color: REVENUE_COLORS.recurring,
									valueFormatter: (v) => formatCurrency(v ?? 0),
								},
								{
									data: d.months.map((m) => m.weighted.delivery),
									label: REVENUE_LABELS.delivery,
									stack: "c",
									color: REVENUE_COLORS.delivery,
									valueFormatter: (v) => formatCurrency(v ?? 0),
								},
								{
									data: d.months.map((m) => m.weighted.successFee),
									label: REVENUE_LABELS.successFee,
									color: REVENUE_COLORS.successFee,
									valueFormatter: (v) => formatCurrency(v ?? 0),
								},
							]}
							borderRadius={3}
							slotProps={{ legend: { hidden: true } }}
							grid={{ horizontal: true }}
						/>
						<div className="flex gap-3 flex-wrap">
							<Key color={tone.muted}>Recorrente já contratada</Key>
							{(Object.keys(REVENUE_LABELS) as (keyof RevenueParts)[]).map((k) => (
								<Key key={k} color={REVENUE_COLORS[k]}>
									{REVENUE_LABELS[k]}
								</Key>
							))}
						</div>
					</div>
					{d.topDeals.length > 0 && (
						<div>
							<Typography variant="caption" color="text.secondary">
								Os 10 negócios que mais pesam no forecast dos próximos 3 meses
							</Typography>
							<DealRows
								deals={d.topDeals}
								right={(deal) => {
									const t = d.topDeals.find((x) => x.id === deal.id);
									return (
										<>
											<b>{formatCompactCurrency(t?.weighted ?? 0)}</b>{" "}
											<span className="opacity-70">
												de {formatCompactCurrency(deal.amount)} · {STAGE_META[deal.stage].label} ·{" "}
												{formatMonth(t?.month ?? null)}
											</span>
										</>
									);
								}}
								empty=""
							/>
						</div>
					)}
					<Typography variant="caption" color="text.secondary">
						Compromisso = só Contrato. Ponderado = valor x chance da etapa
						{d.probabilities.usesDefaults ? " (hoje com chances genéricas; ajuste em Metas)" : ""}. Bruto = tudo
						previsto. Mensalidades entram mês a mês. Success fee é potencial e fica fora da soma.
						{d.noExpectedMonth > 0 ? ` ${d.noExpectedMonth} negócio(s) sem mês previsto ficaram de fora.` : ""}
					</Typography>
				</>
			)}
		</Card>
	);
}

/** Receita realizada no ano por tipo, contra a meta. Success fee separado para não mascarar o risco. */
export function RevenueRealizedCard({ ownerId, serviceId }: { ownerId?: string; serviceId?: number }) {
	const { data } = useGetForecastQuery({ ownerId, serviceId });
	const r = data?.data.realized;
	if (!r) return <LoadingContent />;
	const firm = r.recurring + r.delivery;
	return (
		<Card title={`Receita realizada em ${r.year} por tipo`}>
			<div className="grid gap-4 grid-cols-2 md:grid-cols-4">
				<Figure
					label="Realizado x meta"
					value={formatCompactCurrency(r.total)}
					hint={
						r.goal ? `${formatPercent(r.total / r.goal)} de ${formatCompactCurrency(r.goal)}` : "Sem meta cadastrada"
					}
				/>
				<Figure
					label="Recorrente"
					value={formatCompactCurrency(r.recurring)}
					tone={REVENUE_COLORS.recurring}
					hint="Mensalidades contratadas"
				/>
				<Figure
					label="Por entrega"
					value={formatCompactCurrency(r.delivery)}
					tone={REVENUE_COLORS.delivery}
					hint="Setup, fee fixo, unidades, mínimo"
				/>
				<Figure
					label="Success fee"
					value={formatCompactCurrency(r.successFee)}
					tone={REVENUE_COLORS.successFee}
					hint={`Potencial · ${firm ? formatPercent(r.successFee / (firm + r.successFee)) : "-"} do total`}
				/>
			</div>
			<Typography variant="caption" color="text.secondary">
				Valor dos negócios ganhos no ano separado pelo modelo de cobrança. Success fee depende do resultado do cliente:
				compare com o realizado no handoff.
			</Typography>
		</Card>
	);
}

// ---------------------------------------------------------------- Cobertura de pipeline

export function CoverageCard({ serviceId }: { serviceId?: number }) {
	const tone = useTone();
	const [scope, setScope] = useState("quarter");
	const { data, isLoading } = useGetCoverageQuery({ scope, serviceId });
	const d = data?.data;
	const color = (r: number | null) => (r === null ? undefined : r >= 3 ? tone.good : r >= 1.5 ? tone.warn : tone.bad);
	return (
		<Card
			title="Cobertura de pipeline"
			action={
				<ToggleButtonGroup size="small" exclusive value={scope} onChange={(_e, v) => v && setScope(v)}>
					<ToggleButton value="month">Mês</ToggleButton>
					<ToggleButton value="quarter">Trimestre</ToggleButton>
					<ToggleButton value="year">Ano</ToggleButton>
				</ToggleButtonGroup>
			}
			exportRows={() => ({
				columns: [
					{ key: "company", label: "Empresa" },
					{ key: "amount", label: "Pipeline qualificado", type: "currency" },
					{ key: "share", label: "Peso na cobertura", type: "percent" },
					{ key: "deals", label: "Negócios", type: "number" },
				],
				rows: d?.topCompanies ?? [],
			})}
		>
			{isLoading || !d ? (
				<LoadingContent />
			) : (
				<>
					<div className="grid gap-4 grid-cols-2 md:grid-cols-4">
						<Figure
							label="Cobertura"
							value={ratio(d.ratio)}
							tone={color(d.ratio)}
							hint={
								d.goalRemaining
									? "Pipeline qualificado ÷ meta restante (ref.: 3x)"
									: "Meta do período já batida ou não cadastrada"
							}
						/>
						<Figure label="Cobertura ponderada" value={ratio(d.weightedRatio)} hint="Com a chance de cada etapa" />
						<Figure
							label="Meta restante"
							value={formatCompactCurrency(d.goalRemaining)}
							hint={`Meta ${formatCompactCurrency(d.goal)} · ganho ${formatCompactCurrency(d.won)}`}
						/>
						<Figure
							label="Peso dos 5 maiores clientes"
							value={formatPercent(d.top5Share)}
							tone={(d.top5Share ?? 0) > 0.6 ? tone.bad : undefined}
							hint={`${d.qualifiedCount} negócio(s) qualificados`}
						/>
					</div>
					<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
						<div className="min-w-0">
							<Typography variant="caption" color="text.secondary">
								Principais clientes na cobertura
							</Typography>
							<BarList
								items={d.topCompanies}
								keyOf={(c) => c.companyId}
								label={(c) => (
									<Link to={`/empresas/${c.companyId}`} className="hover:underline" title={c.company}>
										{c.company}
									</Link>
								)}
								value={(c) => c.amount}
								text={(c) => (
									<>
										<b>{formatCompactCurrency(c.amount)}</b>{" "}
										<span className="opacity-60 text-xs">({formatPercent(c.share)})</span>
									</>
								)}
								empty="Sem pipeline qualificado previsto para o período"
							/>
						</div>
						<div className="min-w-0">
							<Typography variant="caption" color="text.secondary">
								Maiores negócios
							</Typography>
							<DealRows
								deals={d.topDeals}
								right={(deal) => (
									<>
										<b>{formatCompactCurrency(deal.amount)}</b>{" "}
										<span className="opacity-70">· {STAGE_META[deal.stage].label}</span>
									</>
								)}
								empty="Nenhum"
							/>
						</div>
					</div>
					<Typography variant="caption" color="text.secondary">
						Qualificado = Apresentação em diante, com previsão de fechar até o fim do período.
						{d.withoutExpectedMonth ? ` ${d.withoutExpectedMonth} negócio(s) sem mês previsto ficaram de fora.` : ""}{" "}
						Cobertura alta concentrada em poucas empresas é risco.
					</Typography>
				</>
			)}
		</Card>
	);
}

// ---------------------------------------------------------------- Eficiência de aquisição: CAC, payback e produto novo

export function AcquisitionCard() {
	const tone = useTone();
	const { data, isLoading } = useGetAcquisitionQuery({});
	const d = data?.data;
	return (
		<Card
			title="Eficiência de aquisição (últimos 12 meses)"
			exportRows={() => ({
				columns: [
					{ key: "channel", label: "Canal" },
					{ key: "cost", label: "Custo", type: "currency" },
					{ key: "newClients", label: "Clientes novos", type: "number" },
					{ key: "cac", label: "CAC", type: "currency" },
					{ key: "revenue", label: "Receita ganha", type: "currency" },
					{ key: "roi", label: "Receita por R$ 1", type: "number" },
				],
				rows: d?.byChannel ?? [],
			})}
		>
			{isLoading || !d ? (
				<LoadingContent />
			) : (
				<>
					{!d.hasCosts && (
						<Typography variant="body2" color="warning.main">
							Nenhum investimento lançado ainda. Lance os custos mensais em Metas › Investimentos (marketing por canal,
							time comercial e produto) para o CAC e o payback aparecerem. Os custos das feiras já entram sozinhos.
						</Typography>
					)}
					<div className="grid gap-4 grid-cols-2 md:grid-cols-4">
						<Figure
							label="CAC"
							value={d.cac === null ? "-" : formatCompactCurrency(d.cac)}
							hint={`${d.newClients} cliente(s) novo(s)`}
						/>
						<Figure
							label="Payback"
							value={d.paybackMonths === null ? "-" : `${d.paybackMonths.toFixed(1).replace(".", ",")} meses`}
							hint="Meses de receita para pagar o CAC"
						/>
						<Figure
							label="Custo de aquisição"
							value={formatCompactCurrency(d.acquisitionCost)}
							hint="Sem investimento em produto"
						/>
						<Figure
							label="Receita mensal por cliente novo"
							value={d.avgMonthlyRevenue === null ? "-" : formatCompactCurrency(d.avgMonthlyRevenue)}
						/>
					</div>
					<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
						<div className="min-w-0 overflow-x-auto">
							<Typography variant="caption" color="text.secondary">
								Por canal
							</Typography>
							<table className="w-full text-sm">
								<thead>
									<tr className="text-xs opacity-70 text-right">
										<th className="text-left font-normal py-1" />
										<th className="font-normal">Custo</th>
										<th className="font-normal">Novos</th>
										<th className="font-normal">CAC</th>
										<th className="font-normal">Receita / R$ 1</th>
									</tr>
								</thead>
								<tbody>
									{d.byChannel.slice(0, 10).map((c) => (
										<tr key={c.channel} className="border-t border-gray-500/15 text-right tabular-nums">
											<td className="text-left py-1.5 truncate max-w-[10rem]">{c.channel}</td>
											<td>{c.cost ? formatCompactCurrency(c.cost) : "-"}</td>
											<td>{c.newClients}</td>
											<td>{c.cac === null ? "-" : formatCompactCurrency(c.cac)}</td>
											<td style={c.roi !== null ? { color: c.roi >= 1 ? tone.good : tone.bad } : undefined}>
												{c.roi === null ? "-" : `${c.roi.toFixed(1).replace(".", ",")}`}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
						<div className="min-w-0">
							<Typography variant="caption" color="text.secondary">
								Produtos com investimento lançado: quanto falta para se pagar
							</Typography>
							{!d.byProduct.length ? (
								<EmptyState compact title="Lance investimentos com o produto escolhido (ex.: Patrimonial)" />
							) : (
								<div className="flex flex-col gap-3">
									{d.byProduct.map((p) => (
										<div key={p.serviceId} className="text-sm flex flex-col gap-1">
											<div className="flex justify-between gap-2">
												<b>{p.service}</b>
												<span className={p.paidBack ? "text-green-700 dark:text-green-400 font-semibold" : ""}>
													{p.paidBack
														? "Já se pagou"
														: `Faltam ${formatCompactCurrency(p.remaining)}${p.salesToBreakEven ? ` · ~${p.salesToBreakEven} venda(s)` : ""}`}
												</span>
											</div>
											<div className="h-3 rounded bg-gray-500/10 overflow-hidden">
												<div
													className="h-full rounded"
													style={{
														width: `${Math.min(100, p.invested ? (p.returned / p.invested) * 100 : 0)}%`,
														background: p.paidBack ? tone.good : tone.ok,
													}}
												/>
											</div>
											<span className="text-xs opacity-70">
												Investido {formatCompactCurrency(p.invested)} · {p.usesMargin ? "margem" : "receita"} gerada{" "}
												{formatCompactCurrency(p.returned)}
												{!p.usesMargin && " (cadastre a margem do serviço para uma conta mais realista)"}
											</span>
										</div>
									))}
								</div>
							)}
						</div>
					</div>
					{d.byKind.length > 0 && (
						<Typography variant="caption" color="text.secondary">
							Custos no período:{" "}
							{d.byKind
								.map(
									(k) =>
										`${INVESTMENT_KIND_LABELS[k.kind as InvestmentKind]?.split(" (")[0] ?? k.kind} ${formatCompactCurrency(k.amount)}`,
								)
								.join(" · ")}
							. CAC = custo de aquisição ÷ clientes novos. Payback = CAC ÷ receita mensal média do cliente novo.
						</Typography>
					)}
				</>
			)}
		</Card>
	);
}

// ---------------------------------------------------------------- Concentração de receita e retenção/expansão

export function ConcentrationCard({ serviceId }: { serviceId?: number }) {
	const tone = useTone();
	const { data, isLoading } = useGetConcentrationQuery({ serviceId });
	const d = data?.data;
	return (
		<Card
			title="Concentração de receita e retenção (últimos 12 meses)"
			exportRows={() => ({
				columns: [
					{ key: "company", label: "Cliente" },
					{ key: "amount", label: "Receita", type: "currency" },
					{ key: "share", label: "Peso", type: "percent" },
					{ key: "deals", label: "Negócios", type: "number" },
				],
				rows: d?.topClients ?? [],
			})}
		>
			{isLoading || !d ? (
				<LoadingContent />
			) : !d.total ? (
				<EmptyState compact title="Nenhuma venda nos últimos 12 meses" />
			) : (
				<>
					<div className="grid gap-4 grid-cols-2 md:grid-cols-4">
						<Figure
							label="Maior cliente"
							value={formatPercent(d.top1Share)}
							tone={(d.top1Share ?? 0) > 0.25 ? tone.bad : undefined}
							hint="da receita"
						/>
						<Figure
							label="5 maiores"
							value={formatPercent(d.top5Share)}
							tone={(d.top5Share ?? 0) > 0.6 ? tone.warn : undefined}
							hint={`${d.clients} cliente(s) compraram`}
						/>
						<Figure
							label="Retenção"
							value={formatPercent(d.retention)}
							hint={`${d.previousClients} cliente(s) do ano anterior · ${d.canceled} cancelado(s)`}
						/>
						<Figure
							label="Expansão da base"
							value={formatCompactCurrency(d.expansionRevenue)}
							hint={`${formatPercent(d.total ? d.expansionRevenue / d.total : null)} da receita · recompra ${formatPercent(d.repurchase)}`}
						/>
					</div>
					<BarList
						items={d.topClients}
						keyOf={(c) => c.companyId}
						label={(c) => (
							<Link to={`/empresas/${c.companyId}`} className="hover:underline" title={c.company}>
								{c.company}
							</Link>
						)}
						value={(c) => c.amount}
						text={(c) => (
							<>
								<b>{formatCompactCurrency(c.amount)}</b>{" "}
								<span className="opacity-60 text-xs">({formatPercent(c.share)})</span>
							</>
						)}
						empty=""
					/>
					<Typography variant="caption" color="text.secondary">
						Receita = negócios ganhos. Expansão = receita de quem já era cliente antes do período. Retenção = clientes
						do ano anterior que não cancelaram na carteira.
					</Typography>
				</>
			)}
		</Card>
	);
}

// ---------------------------------------------------------------- Visão por produto (portfólio)

const DECISION_META = {
	SCALE: { label: "Escalar", color: "success" },
	BET: { label: "Apostar", color: "info" },
	RETHINK: { label: "Repensar", color: "error" },
	KEEP: { label: "Manter", color: "default" },
} as const;

export function PortfolioCard({ ownerId, serviceId }: { ownerId?: string; serviceId?: number }) {
	const { data, isLoading } = useGetServicesDashboardQuery({ ownerId, serviceId });
	const d = data?.data;
	return (
		<Card
			title={`Visão por produto${d ? ` em ${d.year}` : ""}`}
			exportRows={() => ({
				columns: [
					{ key: "service", label: "Produto" },
					{ key: "amount", label: "Receita", type: "currency" },
					{ key: "growth", label: "Vs. ano anterior", type: "percent" },
					{ key: "winRate", label: "Win rate", type: "percent" },
					{ key: "avgTicket", label: "Ticket médio", type: "currency" },
					{ key: "avgCycleDays", label: "Ciclo (dias)", type: "number" },
					{ key: "marginPercent", label: "Margem prevista (%)", type: "number" },
					{ key: "openAmount", label: "Pipeline", type: "currency" },
					{ key: "decision", label: "Leitura" },
					{ key: "reason", label: "Por quê" },
				],
				rows: (d?.services ?? []).map((s) => ({ ...s, decision: s.decision ? DECISION_META[s.decision].label : "" })),
			})}
		>
			{isLoading || !d ? (
				<LoadingContent />
			) : !d.services.length ? (
				<EmptyState compact title="Nenhum negócio no ano" />
			) : (
				<>
					<div className="overflow-x-auto">
						<table className="w-full text-sm min-w-[720px]">
							<thead>
								<tr className="text-xs opacity-70 text-right">
									<th className="text-left font-normal py-1">Produto</th>
									<th className="font-normal">Receita</th>
									<th className="font-normal">Vs. ano ant.</th>
									<th className="font-normal">Win rate</th>
									<th className="font-normal">Ticket</th>
									<th className="font-normal">Ciclo</th>
									<th className="font-normal">Margem</th>
									<th className="font-normal">Pipeline</th>
									<th className="font-normal text-left pl-3">Leitura</th>
								</tr>
							</thead>
							<tbody>
								{d.services.map((s) => (
									<tr key={s.serviceId} className="border-t border-gray-500/15 text-right tabular-nums">
										<td className="text-left py-1.5 truncate max-w-[12rem]">{s.service}</td>
										<td className="font-semibold">{formatCompactCurrency(s.amount)}</td>
										<td
											className={
												(s.growth ?? 0) >= 0 ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400"
											}
										>
											{s.growth === null || s.growth === undefined
												? "-"
												: `${s.growth >= 0 ? "+" : ""}${formatPercent(s.growth)}`}
										</td>
										<td>{formatPercent(s.winRate)}</td>
										<td>{s.avgTicket ? formatCompactCurrency(s.avgTicket) : "-"}</td>
										<td>{days(s.avgCycleDays)}</td>
										<td>
											{s.marginPercent === null || s.marginPercent === undefined ? "-" : `${Number(s.marginPercent)}%`}
										</td>
										<td>{formatCompactCurrency(s.openAmount)}</td>
										<td className="text-left pl-3">
											{s.decision && (
												<Chip
													size="small"
													color={DECISION_META[s.decision].color}
													label={DECISION_META[s.decision].label}
													title={s.reason}
												/>
											)}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<Typography variant="caption" color="text.secondary">
						Leitura sugerida para a conversa: Escalar = cresce e converte acima da mediana; Apostar = pouco histórico e
						pipeline relevante; Repensar = caiu e converte abaixo da mediana, ou margem negativa. A margem vem do
						cadastro do serviço.
					</Typography>
				</>
			)}
		</Card>
	);
}

// ---------------------------------------------------------------- Margem e handoff (prometido x entregue)

export function HandoffStatsCard({ ownerId, serviceId }: { ownerId?: string; serviceId?: number }) {
	const tone = useTone();
	const { data, isLoading } = useGetHandoffStatsQuery({ ownerId, serviceId });
	const d = data?.data;
	return (
		<Card
			title="Handoff: prometido pelo comercial x entregue pela operação"
			exportRows={() => ({
				columns: [
					{ key: "service", label: "Produto" },
					{ key: "total", label: "Vendas com handoff", type: "number" },
					{ key: "fullRate", label: "Entregue como vendido", type: "percent" },
					{ key: "onTimeRate", label: "No prazo prometido", type: "percent" },
					{ key: "accuracy", label: "Success fee realizado ÷ estimado", type: "percent" },
					{ key: "marginPlanned", label: "Margem prevista (%)", type: "number" },
					{ key: "marginActual", label: "Margem realizada (%)", type: "number" },
					{ key: "nps", label: "NPS", type: "number" },
				],
				rows: (d?.byService ?? []).map((s) => ({
					service: s.service,
					total: s.total,
					fullRate: s.scope.fullRate,
					onTimeRate: s.deadline.onTimeRate,
					accuracy: s.successFee.accuracy,
					marginPlanned: s.margin.planned,
					marginActual: s.margin.actual,
					nps: s.satisfaction.nps,
				})),
			})}
		>
			{isLoading || !d ? (
				<LoadingContent />
			) : !d.total ? (
				<EmptyState compact title="Nenhuma venda com handoff ainda. Ele é pedido ao marcar um negócio como ganho." />
			) : (
				<>
					<div className="grid gap-4 grid-cols-2 md:grid-cols-5">
						<Figure
							label="Escopo entregue como vendido"
							value={formatPercent(d.scope.fullRate)}
							hint={`${d.pending} em entrega · ${d.scope.partial} parcial · ${d.scope.notDelivered} não entregue`}
						/>
						<Figure
							label="No prazo prometido"
							value={formatPercent(d.deadline.onTimeRate)}
							tone={d.deadline.late ? tone.bad : undefined}
							hint={`${d.deadline.late} atrasada(s) · lead time ${days(d.deadline.avgLeadTimeDays)}`}
						/>
						<Figure
							label="Success fee realizado ÷ estimado"
							value={formatPercent(d.successFee.accuracy)}
							hint={`${formatCompactCurrency(d.successFee.actual)} de ${formatCompactCurrency(d.successFee.estimated)} · ${formatCompactCurrency(d.successFee.pendingEstimate)} a apurar`}
						/>
						<Figure
							label="Margem prevista x realizada"
							value={d.margin.planned === null ? "-" : `${d.margin.planned}% → ${d.margin.actual}%`}
							tone={d.margin.planned !== null && (d.margin.actual ?? 0) < d.margin.planned ? tone.bad : undefined}
							hint={`${d.margin.samples} venda(s) com as duas margens`}
						/>
						<Figure
							label="Satisfação (NPS)"
							value={d.satisfaction.nps ?? "-"}
							hint={`Nota média ${d.satisfaction.average ?? "-"} · ${d.satisfaction.samples} resposta(s)`}
						/>
					</div>
					{d.byService.length > 1 && (
						<div className="overflow-x-auto">
							<table className="w-full text-sm">
								<thead>
									<tr className="text-xs opacity-70 text-right">
										<th className="text-left font-normal py-1">Produto</th>
										<th className="font-normal">Vendas</th>
										<th className="font-normal">Como vendido</th>
										<th className="font-normal">No prazo</th>
										<th className="font-normal">Fee real ÷ est.</th>
										<th className="font-normal">Margem prev. → real</th>
										<th className="font-normal">NPS</th>
									</tr>
								</thead>
								<tbody>
									{d.byService.map((s) => (
										<tr key={s.service} className="border-t border-gray-500/15 text-right tabular-nums">
											<td className="text-left py-1.5">{s.service}</td>
											<td>{s.total}</td>
											<td>{formatPercent(s.scope.fullRate)}</td>
											<td>{formatPercent(s.deadline.onTimeRate)}</td>
											<td>{formatPercent(s.successFee.accuracy)}</td>
											<td>{s.margin.planned === null ? "-" : `${s.margin.planned}% → ${s.margin.actual}%`}</td>
											<td>{s.satisfaction.nps ?? "-"}</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					)}
					{d.pending.some((p) => p.late) && (
						<div>
							<Typography variant="caption" color="error" className="font-semibold">
								Entregas com o prazo prometido vencido
							</Typography>
							<SimpleList
								items={d.pending.filter((p) => p.late).slice(0, 8)}
								empty=""
								render={(p) => (
									<div key={p.id} className="py-2 text-sm flex justify-between gap-2">
										<DealLink deal={p.deal} />
										<span className="text-xs whitespace-nowrap">
											{p.deliveryOwner} · prometido {formatShortDate(p.promisedAt)}
										</span>
									</div>
								)}
							/>
						</div>
					)}
					<Typography variant="caption" color="text.secondary">
						A operação atualiza a entrega no card do negócio (Handoff para a operação). Margem prevista vem do serviço.
					</Typography>
				</>
			)}
		</Card>
	);
}
