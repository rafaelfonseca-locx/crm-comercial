import { EmptyState } from "@/components/ui/EmptyState";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { FreeBusyHint } from "@/features/google/FreeBusyHint";
import { useAskDialog } from "@/hooks/useAskDialog";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import {
	useCreateActivityMutation,
	useDeleteActivityMutation,
	useGetDealActivitiesQuery,
	useGetGoogleStatusQuery,
	useGetUsersQuery,
	useSyncTranscriptMutation,
	useUpdateActivityMutation,
} from "@/store/api/endpoints";
import type { Activity, ActivityType, DealDetail } from "@/store/api/types";
import { formatDateTime, formatRelativeDay, timeAgo } from "@/utils/formatters";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Collapse from "@mui/material/Collapse";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import {
	ArrowRightLeft,
	CalendarClock,
	FileText,
	type LucideIcon,
	Mail,
	MessageCircle,
	Phone,
	Repeat,
	Settings2,
	SquareCheck,
	StickyNote,
	Trash2,
	Video,
} from "lucide-react";
import { useState } from "react";
import { SimpleSelect } from "./components";
import { ACTIVITY_LABELS, MEETING_CHANNEL_LABELS, MEETING_KIND_LABELS } from "./constants";

export const ACTIVITY_ICONS: Record<ActivityType, LucideIcon> = {
	NOTE: StickyNote,
	CALL: Phone,
	EMAIL: Mail,
	WHATSAPP: MessageCircle,
	MEETING: Video,
	FOLLOW_UP: Repeat,
	TASK: SquareCheck,
	STAGE_CHANGE: ArrowRightLeft,
	SYSTEM: Settings2,
};

const COMPOSER_TYPES: ActivityType[] = ["NOTE", "CALL", "EMAIL", "WHATSAPP", "FOLLOW_UP", "TASK", "MEETING"];
/** Datas no input datetime-local (hora local). */
const toLocalInput = (date: Date) => {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

function Composer({ deal }: { deal: DealDetail }) {
	const { user } = useAuth();
	const notify = useNotify();
	const [type, setType] = useState<ActivityType>("NOTE");
	const [title, setTitle] = useState("");
	const [body, setBody] = useState("");
	const [schedule, setSchedule] = useState(false);
	const [dueAt, setDueAt] = useState("");
	const [assigneeId, setAssigneeId] = useState<string | null>(deal.ownerId ?? user?.id ?? null);
	const [channel, setChannel] = useState<string | null>("ONLINE");
	const [kind, setKind] = useState<string | null>("PRESENTATION");
	const [duration, setDuration] = useState("60");
	const [syncGoogle, setSyncGoogle] = useState(true);
	const { data: users } = useGetUsersQuery();
	const { data: google } = useGetGoogleStatusQuery();
	const [create, { isLoading }] = useCreateActivityMutation();

	const needsDate = type === "TASK" || type === "FOLLOW_UP" || type === "MEETING";
	const isScheduled = needsDate || schedule;
	const googleReady = !!google?.data.configured;

	const reset = () => {
		setTitle("");
		setBody("");
		setDueAt("");
		setSchedule(false);
	};

	const handleSave = async () => {
		if (isScheduled && !dueAt) return notify.apiError(null, "Informe a data e a hora");
		if (!isScheduled && !body.trim() && !title.trim()) return notify.apiError(null, "Escreva o que aconteceu");
		try {
			await create({
				dealId: deal.id,
				type,
				title: title || (type === "MEETING" ? `${MEETING_KIND_LABELS[kind as "OTHER"] ?? "Reunião"}` : null),
				body: body || null,
				dueAt: isScheduled ? new Date(dueAt).toISOString() : null,
				assigneeId: isScheduled ? assigneeId : null,
				...(type === "MEETING"
					? {
							meetingChannel: channel,
							meetingKind: kind,
							durationMin: Number(duration) || 60,
							syncGoogle: googleReady && syncGoogle,
						}
					: {}),
			}).unwrap();
			notify.success(isScheduled ? "Agendado" : "Registrado no histórico");
			reset();
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<Paper variant="outlined" className="p-3 space-y-3">
			<Tabs
				value={type}
				onChange={(_e, value) => setType(value)}
				variant="scrollable"
				scrollButtons="auto"
				sx={{ minHeight: 36, "& .MuiTab-root": { minHeight: 36, py: 0.5, px: 1.5, minWidth: 0 } }}
			>
				{COMPOSER_TYPES.map((t) => {
					const Icon = ACTIVITY_ICONS[t];
					return <Tab key={t} value={t} icon={<Icon size={15} />} iconPosition="start" label={ACTIVITY_LABELS[t]} />;
				})}
			</Tabs>
			{(needsDate || type !== "NOTE") && (
				<TextField
					size="small"
					fullWidth
					label={type === "MEETING" ? "Título da reunião" : type === "TASK" ? "O que precisa ser feito" : "Assunto"}
					value={title}
					onChange={(e) => setTitle(e.target.value)}
				/>
			)}
			<TextField
				size="small"
				fullWidth
				multiline
				minRows={2}
				label={type === "NOTE" ? "Anotação" : "Detalhes"}
				value={body}
				onChange={(e) => setBody(e.target.value)}
			/>
			{!needsDate && (
				<FormControlLabel
					control={<Checkbox size="small" checked={schedule} onChange={(e) => setSchedule(e.target.checked)} />}
					label="Agendar para depois (em vez de registrar como feito)"
				/>
			)}
			{isScheduled && (
				<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
					<TextField
						size="small"
						type="datetime-local"
						label="Data e hora"
						value={dueAt}
						onChange={(e) => setDueAt(e.target.value)}
						slotProps={{
							inputLabel: { shrink: true },
							htmlInput: { min: toLocalInput(new Date(Date.now() - 86400000)) },
						}}
					/>
					<SimpleSelect
						label="Responsável"
						value={assigneeId}
						onChange={setAssigneeId}
						options={(users?.data ?? []).map((u) => ({ value: u.id, label: u.name }))}
					/>
				</div>
			)}
			{type === "MEETING" && (
				<div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
					<SimpleSelect
						label="Canal"
						value={channel}
						onChange={setChannel}
						options={Object.entries(MEETING_CHANNEL_LABELS).map(([value, label]) => ({ value, label }))}
					/>
					<SimpleSelect
						label="Tipo de reunião"
						value={kind}
						onChange={setKind}
						options={Object.entries(MEETING_KIND_LABELS).map(([value, label]) => ({ value, label }))}
					/>
					<TextField
						size="small"
						type="number"
						label="Duração (min)"
						value={duration}
						onChange={(e) => setDuration(e.target.value)}
					/>
					{googleReady && dueAt && !Number.isNaN(new Date(dueAt).getTime()) && (
						<div className="sm:col-span-3">
							<FreeBusyHint dueAt={new Date(dueAt).toISOString()} durationMin={Number(duration) || 60} />
						</div>
					)}
					{googleReady && (
						<FormControlLabel
							className="sm:col-span-3"
							control={<Checkbox size="small" checked={syncGoogle} onChange={(e) => setSyncGoogle(e.target.checked)} />}
							label={
								channel === "ONLINE"
									? "Criar convite no Google Agenda com link do Meet (convida o contato principal)"
									: "Criar convite no Google Agenda (convida o contato principal)"
							}
						/>
					)}
				</div>
			)}
			<div className="flex justify-end">
				<Button onClick={handleSave} loading={isLoading} size="small">
					{isScheduled ? "Agendar" : "Registrar"}
				</Button>
			</div>
		</Paper>
	);
}

function ActivityItem({ activity }: { activity: Activity }) {
	const notify = useNotify();
	const { askBeforeDelete } = useAskDialog();
	const [update] = useUpdateActivityMutation();
	const [remove] = useDeleteActivityMutation();
	const [sync, { isLoading: syncing }] = useSyncTranscriptMutation();
	const [showTranscript, setShowTranscript] = useState(false);
	const Icon = ACTIVITY_ICONS[activity.type];
	const automatic = activity.type === "STAGE_CHANGE" || activity.type === "SYSTEM";
	const pending = !activity.completedAt && !!activity.dueAt;
	const overdue = pending && activity.dueAt && new Date(activity.dueAt) < new Date();

	const toggle = async () => {
		try {
			await update({ id: activity.id, completed: !activity.completedAt }).unwrap();
		} catch (err) {
			notify.apiError(err);
		}
	};
	const isMeeting = activity.type === "MEETING";
	const markNoShow = async (noShow: boolean) => {
		try {
			await update({ id: activity.id, noShow }).unwrap();
			if (noShow) notify.success("Reunião marcada como “não compareceu”. Reagende se fizer sentido.");
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<div className="flex gap-3 py-3 border-b last:border-b-0">
			<Box
				className="flex items-center justify-center w-8 h-8 rounded-full shrink-0"
				sx={{ bgcolor: automatic ? "action.hover" : "action.selected" }}
			>
				<Icon size={15} strokeWidth={1.75} />
			</Box>
			<div className="min-w-0 flex-1 space-y-0.5">
				<div className="flex items-start justify-between gap-2">
					<Typography variant="body2" className={automatic ? "" : "font-semibold"}>
						{activity.title ?? ACTIVITY_LABELS[activity.type]}
						{activity.meetingKind && (
							<Typography component="span" variant="caption" color="text.secondary">
								{" "}
								· {MEETING_KIND_LABELS[activity.meetingKind]}
								{activity.meetingChannel ? ` · ${MEETING_CHANNEL_LABELS[activity.meetingChannel]}` : ""}
							</Typography>
						)}
					</Typography>
					{!automatic && (
						<div className="flex items-center shrink-0">
							{isMeeting && activity.noShow && (
								<Tooltip title="O cliente não apareceu. Clique para desfazer.">
									<Button size="small" color="warning" onClick={() => markNoShow(false)}>
										No-show
									</Button>
								</Tooltip>
							)}
							{isMeeting && overdue && !activity.noShow && (
								<Tooltip title="O cliente não apareceu (conta como “não compareceu” no painel)">
									<Button size="small" color="warning" onClick={() => markNoShow(true)}>
										Não compareceu
									</Button>
								</Tooltip>
							)}
							{activity.dueAt && !activity.noShow && (
								<Tooltip title={activity.completedAt ? "Reabrir" : "Marcar como feita"}>
									<Checkbox size="small" checked={!!activity.completedAt} onChange={toggle} />
								</Tooltip>
							)}
							<IconButton
								size="small"
								aria-label="Excluir"
								onClick={() =>
									askBeforeDelete({
										title: "Excluir atividade?",
										subtitle: activity.googleEventId ? "O evento no Google Agenda também será cancelado." : "",
										onRemove: async () => {
											await remove(activity.id).unwrap();
										},
									})
								}
							>
								<Trash2 size={14} />
							</IconButton>
						</div>
					)}
				</div>
				{activity.body && (
					<Typography variant="body2" color="text.secondary" className="whitespace-pre-wrap">
						{activity.body}
					</Typography>
				)}
				{activity.meetingUrl && (
					<a href={activity.meetingUrl} target="_blank" rel="noreferrer" className="text-sm underline">
						Abrir link da reunião
					</a>
				)}
				{activity.aiSummary && (
					<Box className="rounded-md p-2 mt-1 text-sm whitespace-pre-wrap" sx={{ bgcolor: "action.hover" }}>
						<b>Resumo da reunião</b>
						{"\n"}
						{activity.aiSummary}
					</Box>
				)}
				{activity.transcript && (
					<>
						<Button size="small" variant="text" onClick={() => setShowTranscript(!showTranscript)}>
							{showTranscript ? "Esconder transcrição" : "Ver transcrição"}
						</Button>
						<Collapse in={showTranscript}>
							<Box
								className="rounded-md p-2 text-xs whitespace-pre-wrap max-h-80 overflow-y-auto"
								sx={{ bgcolor: "action.hover" }}
							>
								{activity.transcript}
							</Box>
						</Collapse>
					</>
				)}
				{activity.type === "MEETING" && activity.meetingUrl?.includes("meet.google") && !activity.transcript && (
					<Button
						size="small"
						variant="text"
						startIcon={<FileText size={14} />}
						loading={syncing}
						onClick={async () => {
							try {
								const result = await sync(activity.id).unwrap();
								notify.success(result.data.message);
							} catch (err) {
								notify.apiError(err);
							}
						}}
					>
						Buscar transcrição
					</Button>
				)}
				<Typography variant="caption" color={overdue ? "error" : "text.disabled"} component="div">
					{pending && activity.dueAt
						? `${overdue ? "Atrasada · " : ""}${formatRelativeDay(activity.dueAt)}`
						: activity.dueAt
							? formatDateTime(activity.dueAt)
							: timeAgo(activity.createdAt)}
					{activity.assignee && pending ? ` · ${activity.assignee.name}` : ""}
					{activity.author && !pending ? ` · ${activity.author.name}` : ""}
				</Typography>
			</div>
			{pending && activity.assignee && <UserAvatar user={activity.assignee} size={24} />}
		</div>
	);
}

export function ActivityPanel({ deal }: { deal: DealDetail }) {
	const { data } = useGetDealActivitiesQuery(deal.id);
	const activities = data?.data ?? [];
	const pending = activities
		.filter((a) => a.dueAt && !a.completedAt)
		.sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? ""));
	const history = activities.filter((a) => !(a.dueAt && !a.completedAt));

	return (
		<div className="space-y-4">
			<Composer deal={deal} />
			<Paper variant="outlined" className="px-4 py-2">
				<Typography variant="subtitle2" className="font-bold pt-2 flex items-center gap-2">
					<CalendarClock size={16} /> Próximas atividades
				</Typography>
				{pending.length === 0 ? (
					<EmptyState compact title="Nada agendado" description="Agende o próximo passo para o negócio não esfriar." />
				) : (
					pending.map((a) => <ActivityItem key={a.id} activity={a} />)
				)}
			</Paper>
			<Paper variant="outlined" className="px-4 py-2">
				<Typography variant="subtitle2" className="font-bold pt-2">
					Histórico
				</Typography>
				{history.length === 0 ? (
					<EmptyState compact title="Sem histórico ainda" />
				) : (
					history.map((a) => <ActivityItem key={a.id} activity={a} />)
				)}
			</Paper>
		</div>
	);
}
