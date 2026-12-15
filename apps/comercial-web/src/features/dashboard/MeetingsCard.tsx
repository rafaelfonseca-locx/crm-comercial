import { LoadingContent } from "@/components/feedback/LoadingContent";
import { EmptyState } from "@/components/ui/EmptyState";
import { Panel } from "@/components/ui/Panel";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { formatMonth } from "@/features/deals/components";
import { MEETING_CHANNEL_LABELS, MEETING_KIND_LABELS } from "@/features/deals/constants";
import { useGetMeetingsDashboardQuery } from "@/store/api/endpoints";
import type { MeetingChannel, MeetingKind, MeetingsDashboard } from "@/store/api/types";
import { formatPercent, formatShortDate } from "@/utils/formatters";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { BarChart } from "@mui/x-charts/BarChart";
import { Repeat, X } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { Link } from "react-router";
import { YearDelta } from "./blocks";
import { useTone } from "./manager";
import { Key } from "./ui";

type Filter = "all" | "held" | "noShow" | "notHeld" | "upcoming" | "rescheduled";
const FILTER_LABELS: Record<Filter, string> = {
	all: "Agendadas",
	held: "Realizadas",
	noShow: "Não compareceu",
	notHeld: "Não realizadas",
	upcoming: "Por vir",
	rescheduled: "Reagendadas",
};

const bucketLabel = (period: string, group: "week" | "month") =>
	group === "week" ? `${period.slice(8, 10)}/${period.slice(5, 7)}` : formatMonth(period);

function StatButton({
	label,
	value,
	hint,
	color,
	onClick,
}: {
	label: string;
	value: number;
	hint?: ReactNode;
	color?: string;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			className="text-left rounded-lg px-3 py-2 hover:bg-gray-500/10 focus-visible:outline focus-visible:outline-2 border border-gray-500/20 min-w-0"
			title={`Ver as reuniões: ${label.toLowerCase()}`}
		>
			<div className="flex items-center gap-1.5 text-xs uppercase tracking-wide opacity-70">
				{color && <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: color }} aria-hidden />}
				{label}
			</div>
			<div className="text-2xl font-bold tabular-nums">{value}</div>
			{hint && <div className="text-xs opacity-80">{hint}</div>}
		</button>
	);
}

/** Lista das reuniões do período, filtrada por situação ou executivo. */
function MeetingsDialog({
	data,
	filter,
	userId,
	onClose,
	onFilter,
}: {
	data: MeetingsDashboard;
	filter: Filter;
	userId?: string;
	onClose: () => void;
	onFilter: (f: Filter) => void;
}) {
	const tone = useTone();
	const items = data.items.filter(
		(i) =>
			(!userId || i.user?.id === userId) &&
			(filter === "all" ? true : filter === "rescheduled" ? i.rescheduledCount > 0 : i.status === filter),
	);
	const statusMeta = {
		held: { label: "Realizada", color: tone.good },
		noShow: { label: "Não compareceu", color: tone.warn },
		notHeld: { label: "Não realizada", color: tone.bad },
		upcoming: { label: "Por vir", color: tone.muted },
	};
	const user = data.byUser.find((u) => u.user.id === userId)?.user;
	return (
		<Dialog open onClose={onClose} fullWidth maxWidth="md">
			<DialogTitle className="flex items-center justify-between gap-2">
				<span>Reuniões{user ? ` de ${user.name}` : ""}</span>
				<IconButton aria-label="Fechar" onClick={onClose}>
					<X size={18} />
				</IconButton>
			</DialogTitle>
			<DialogContent className="flex flex-col gap-3">
				<ToggleButtonGroup
					size="small"
					exclusive
					value={filter}
					onChange={(_e, v) => v && onFilter(v)}
					className="flex-wrap"
				>
					{(Object.keys(FILTER_LABELS) as Filter[]).map((f) => (
						<ToggleButton key={f} value={f}>
							{FILTER_LABELS[f]}
						</ToggleButton>
					))}
				</ToggleButtonGroup>
				{!items.length ? (
					<EmptyState compact title="Nenhuma reunião nesse filtro" />
				) : (
					<div className="flex flex-col divide-y divide-gray-500/15">
						{items.map((i) => (
							<div
								key={i.id}
								className="py-2 text-sm grid grid-cols-[5rem_minmax(0,1fr)_auto] sm:grid-cols-[5rem_minmax(0,1fr)_8rem_7rem] gap-x-3 items-center"
							>
								<span className="tabular-nums">{formatShortDate(i.date)}</span>
								<div className="min-w-0">
									{i.deal ? (
										<Link to={`/negocios/${i.deal.id}`} className="hover:underline">
											<span className="font-semibold">{i.deal.company.name}</span>
											<span className="opacity-70"> · {i.deal.service.name}</span>
										</Link>
									) : (
										<span className="font-semibold">{i.title}</span>
									)}
									<div className="text-xs opacity-70 truncate">
										{[
											i.kind ? MEETING_KIND_LABELS[i.kind as MeetingKind] : null,
											i.channel ? MEETING_CHANNEL_LABELS[i.channel as MeetingChannel] : "Canal não informado",
											i.rescheduledCount ? `reagendada ${i.rescheduledCount}x` : null,
										]
											.filter(Boolean)
											.join(" · ")}
									</div>
								</div>
								<span className="hidden sm:flex items-center gap-1.5 min-w-0">
									{i.user && <UserAvatar user={i.user} size={18} />}
									<span className="truncate text-xs">{i.user?.name ?? "-"}</span>
								</span>
								<span className="text-xs font-semibold text-right" style={{ color: statusMeta[i.status].color }}>
									{statusMeta[i.status].label}
								</span>
							</div>
						))}
					</div>
				)}
				{data.items.length >= 500 && (
					<Typography variant="caption" color="text.secondary">
						Mostrando as 500 reuniões mais recentes do período.
					</Typography>
				)}
			</DialogContent>
		</Dialog>
	);
}

/**
 * Reuniões num cartão só: agendadas, realizadas, não realizadas, reagendadas e por vir (clicáveis),
 * a evolução no tempo, o canal (online x presencial) e o resultado por executivo.
 */
export function MeetingsCard({
	period,
	label,
	ownerId,
	serviceId,
	showUsers = true,
}: {
	period: string;
	label: string;
	ownerId?: string;
	serviceId?: number;
	showUsers?: boolean;
}) {
	const tone = useTone();
	const { data, isLoading } = useGetMeetingsDashboardQuery({ period, ownerId, serviceId });
	const [open, setOpen] = useState<{ filter: Filter; userId?: string } | null>(null);
	const d = data?.data;
	const s = d?.stats;
	const past = s ? s.held + s.notHeld + (s.noShow ?? 0) : 0;
	const channels = s
		? [
				{ key: "online", label: "Online", value: s.online, held: s.heldOnline, color: tone.ok },
				{ key: "inPerson", label: "Presencial", value: s.inPerson, held: s.heldInPerson, color: "#f47230" },
				{ key: "none", label: "Não informado", value: s.noChannel, held: null, color: tone.muted },
			]
		: [];
	const channelMax = Math.max(1, ...channels.map((c) => c.value));
	const users = d?.byUser ?? [];
	const userMax = Math.max(1, ...users.map((u) => u.scheduled));
	return (
		<Panel
			info={
				'Reunião apagada não entra na conta. "Não compareceu" é quando o cliente não apareceu (marcado na reunião). Cancelada ou sem baixa aparece como "não realizada" quando a data passa sem ser marcada como feita. Realizadas + não realizadas = agendadas.'
			}
			title={`Reuniões ${label}`}
			exportRows={() => ({
				columns: [
					{ key: "date", label: "Data" },
					{ key: "company", label: "Empresa" },
					{ key: "service", label: "Serviço" },
					{ key: "user", label: "Executivo" },
					{ key: "channel", label: "Canal" },
					{ key: "status", label: "Situação" },
					{ key: "rescheduled", label: "Reagendamentos", type: "number" },
				],
				rows: (d?.items ?? []).map((i) => ({
					date: formatShortDate(i.date),
					company: i.deal?.company.name ?? i.title,
					service: i.deal?.service.name ?? "",
					user: i.user?.name ?? "",
					channel: i.channel ? MEETING_CHANNEL_LABELS[i.channel as MeetingChannel] : "",
					status: { held: "Realizada", noShow: "Não compareceu", notHeld: "Não realizada", upcoming: "Por vir" }[
						i.status
					],
					rescheduled: i.rescheduledCount,
				})),
			})}
		>
			{isLoading || !d || !s ? (
				<LoadingContent />
			) : !s.scheduled && !d.previous.scheduled ? (
				<EmptyState compact title="Nenhuma reunião no período" />
			) : (
				<>
					<div className="grid gap-2 grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
						<StatButton
							label="Agendadas"
							value={s.scheduled}
							hint={<YearDelta current={s.scheduled} previous={d.previous.scheduled} />}
							onClick={() => setOpen({ filter: "all" })}
						/>
						<StatButton
							label="Realizadas"
							value={s.held}
							color={tone.good}
							hint={past ? `${formatPercent(s.held / past)} das que já passaram` : undefined}
							onClick={() => setOpen({ filter: "held" })}
						/>
						<StatButton
							label="Não compareceu"
							value={s.noShow ?? 0}
							color={tone.warn}
							hint={past ? `${formatPercent((s.noShow ?? 0) / past)} das que já passaram` : "Cliente não apareceu"}
							onClick={() => setOpen({ filter: "noShow" })}
						/>
						<StatButton
							label="Não realizadas"
							value={s.notHeld}
							color={tone.bad}
							hint="Data passou sem marcar como feita"
							onClick={() => setOpen({ filter: "notHeld" })}
						/>
						<StatButton
							label="Reagendadas"
							value={s.rescheduled ?? 0}
							hint="Tiveram a data trocada"
							onClick={() => setOpen({ filter: "rescheduled" })}
						/>
						<StatButton
							label="Por vir"
							value={s.upcoming}
							color={tone.muted}
							hint="Já agendadas"
							onClick={() => setOpen({ filter: "upcoming" })}
						/>
					</div>
					<div className="grid gap-4 grid-cols-1 lg:grid-cols-3">
						<div className="lg:col-span-2 min-w-0">
							<Typography variant="caption" color="text.secondary">
								Evolução por {d.group === "week" ? "semana" : "mês"}
							</Typography>
							<BarChart
								height={220}
								margin={{ top: 10, right: 10, bottom: 30, left: 36 }}
								xAxis={[
									{
										scaleType: "band",
										data: d.series.map((p) => bucketLabel(p.period, d.group)),
										tickLabelStyle: { fontSize: 11 },
									},
								]}
								yAxis={[{ tickMinStep: 1, tickLabelStyle: { fontSize: 11 } }]}
								series={[
									{ data: d.series.map((p) => p.held), label: "Realizadas", stack: "m", color: tone.good },
									{ data: d.series.map((p) => p.noShow ?? 0), label: "Não compareceu", stack: "m", color: tone.warn },
									{ data: d.series.map((p) => p.notHeld), label: "Não realizadas", stack: "m", color: tone.bad },
								]}
								borderRadius={3}
								slotProps={{ legend: { hidden: true } }}
								grid={{ horizontal: true }}
							/>
						</div>
						<div className="flex flex-col gap-2 min-w-0">
							<Typography variant="caption" color="text.secondary">
								Canal das reuniões
							</Typography>
							{channels
								.filter((c) => c.key !== "none" || c.value > 0)
								.map((c) => (
									<div key={c.key} className="flex flex-col gap-1 text-sm">
										<div className="flex justify-between gap-2">
											<span>{c.label}</span>
											<span className="tabular-nums">
												<b>{c.value}</b>
												{s.scheduled > 0 && (
													<span className="opacity-60"> ({formatPercent(c.value / s.scheduled)})</span>
												)}
											</span>
										</div>
										<div className="h-3 rounded bg-gray-500/10 overflow-hidden">
											<div
												className="h-full rounded"
												style={{ width: `${(c.value / channelMax) * 100}%`, background: c.color }}
											/>
										</div>
										{c.held !== null && <span className="text-xs opacity-70">{c.held} realizada(s)</span>}
										{c.key === "none" && (
											<span className="text-xs opacity-70">Informe online ou presencial ao agendar</span>
										)}
									</div>
								))}
						</div>
					</div>
					{showUsers && users.length > 1 && (
						<div className="flex flex-col gap-2">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<Typography variant="caption" color="text.secondary">
									Por executivo
								</Typography>
								<div className="flex gap-3">
									<Key color={tone.good}>Realizadas</Key>
									<Key color={tone.warn}>Não compareceu</Key>
									<Key color={tone.bad}>Não realizadas</Key>
									<Key color={tone.muted}>Por vir</Key>
								</div>
							</div>
							{users.map((u) => (
								<button
									type="button"
									key={u.user.id}
									onClick={() => setOpen({ filter: "all", userId: u.user.id })}
									className="grid grid-cols-[minmax(7rem,11rem)_1fr_auto] items-center gap-3 text-sm text-left rounded hover:bg-gray-500/5 py-0.5"
								>
									<span className="flex items-center gap-2 min-w-0">
										<UserAvatar user={u.user} size={20} />
										<span className="truncate">{u.user.name}</span>
									</span>
									<Tooltip
										arrow
										title={`${u.held} realizada(s), ${u.noShow ?? 0} não compareceu, ${u.notHeld} não realizada(s), ${u.upcoming} por vir, ${u.rescheduled} reagendada(s)`}
									>
										<div className="h-4 flex gap-[2px]" style={{ width: `${(u.scheduled / userMax) * 100}%` }}>
											{u.held > 0 && (
												<div className="h-full rounded-sm" style={{ flex: u.held, background: tone.good }} />
											)}
											{(u.noShow ?? 0) > 0 && (
												<div className="h-full rounded-sm" style={{ flex: u.noShow, background: tone.warn }} />
											)}
											{u.notHeld > 0 && (
												<div className="h-full rounded-sm" style={{ flex: u.notHeld, background: tone.bad }} />
											)}
											{u.upcoming > 0 && (
												<div className="h-full rounded-sm" style={{ flex: u.upcoming, background: tone.muted }} />
											)}
										</div>
									</Tooltip>
									<span className="whitespace-nowrap tabular-nums text-xs">
										<b className="text-sm">{u.held}</b> de {u.scheduled}
										{u.rescheduled > 0 && (
											<span className="ml-2 opacity-70" title="Reagendadas">
												<Repeat size={11} className="inline -mt-0.5" aria-hidden /> {u.rescheduled}
											</span>
										)}
									</span>
								</button>
							))}
						</div>
					)}
				</>
			)}
			{open && d && (
				<MeetingsDialog
					data={d}
					filter={open.filter}
					userId={open.userId}
					onClose={() => setOpen(null)}
					onFilter={(filter) => setOpen({ ...open, filter })}
				/>
			)}
		</Panel>
	);
}
