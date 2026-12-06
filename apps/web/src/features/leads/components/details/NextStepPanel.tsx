import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { STAGE_META } from "@/features/leads/constants";
import { useNotify } from "@/hooks/useNotify";
import type { Lead } from "@/store/api/@types/lead.types";
import type { CadenceTouch, LeadPlaybook, StepChannel } from "@/store/api/@types/playbook.types";
import {
	useCancelCadenceMutation,
	useCompleteCadenceTouchMutation,
	useGetLeadPlaybookQuery,
	useLogLeadObjectionMutation,
	usePostponeCadenceTouchMutation,
	useReplyCadenceMutation,
	useSkipCadenceTouchMutation,
	useStartCadenceMutation,
	useToggleChecklistItemMutation,
	useToggleLeadScriptItemMutation,
} from "@/store/api/hooks";
import { formatShortDate, whatsappLink } from "@/utils/formatters";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import {
	CalendarClock,
	Check,
	ChevronDown,
	ChevronUp,
	Compass,
	Copy,
	Mail,
	MessageCircle,
	MessageSquareReply,
	Phone,
	Repeat,
	SkipForward,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useLeadDialogs } from "../dialogs/LeadDialogsProvider";

const CHANNEL_META: Record<StepChannel, { label: string; icon: typeof Phone }> = {
	WHATSAPP: { label: "WhatsApp", icon: MessageCircle },
	CALL: { label: "Ligação", icon: Phone },
	EMAIL: { label: "E-mail", icon: Mail },
};

type Run = (action: () => Promise<unknown>, message: string) => Promise<void>;

function useRun(): Run {
	const notify = useNotify();
	return async (action, message) => {
		try {
			await action();
			notify.success(message);
		} catch (error) {
			notify.apiError(error);
		}
	};
}

/** Painel "Próximo passo": cadência da situação, roteiro da etapa e respostas às objeções. */
export function NextStepPanel({ lead }: { lead: Lead }) {
	const active = lead.status === "OPEN" && lead.kind === "PROSPECT";
	const { data } = useGetLeadPlaybookQuery(lead.id, { skip: !active });
	const [open, setOpen] = useState(true);
	const [tab, setTab] = useState<"script" | "objections">("script");
	const playbook = data?.data;
	if (!active || !playbook) return null;

	const stageLabel = STAGE_META[lead.stage].label;
	return (
		<Paper className="rounded-xl" sx={{ border: 1, borderColor: "divider" }} data-cy="next-step-panel">
			<div className="flex items-center gap-2 px-4 py-3">
				<Compass size={18} strokeWidth={1.5} aria-hidden />
				<Typography className="font-semibold">Próximo passo</Typography>
				<Typography variant="caption" color="text.secondary" className="truncate">
					{stageLabel} · {playbook.cadence ? playbook.cadence.name : playbook.suggestion.reason}
				</Typography>
				<IconButton
					size="small"
					className="ml-auto"
					onClick={() => setOpen((v) => !v)}
					aria-label={open ? "Recolher próximo passo" : "Expandir próximo passo"}
				>
					{open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
				</IconButton>
			</div>
			<Collapse in={open}>
				<div className="px-4 pb-4 space-y-4">
					<CadenceSection lead={lead} playbook={playbook} />
					<div>
						<Tabs value={tab} onChange={(_, v) => setTab(v)} aria-label="Roteiro e objeções" variant="scrollable">
							<Tab value="script" label="Roteiro da etapa" />
							<Tab value="objections" label="O cliente disse…" />
						</Tabs>
						<Box className="pt-3">
							{tab === "script" ? (
								<ScriptSection lead={lead} playbook={playbook} />
							) : (
								<ObjectionsSection lead={lead} playbook={playbook} />
							)}
						</Box>
					</div>
				</div>
			</Collapse>
		</Paper>
	);
}

function CadenceSection({ lead, playbook }: { lead: Lead; playbook: LeadPlaybook }) {
	const run = useRun();
	const dialogs = useLeadDialogs();
	const [startCadence, { isLoading: isStarting }] = useStartCadenceMutation();
	const [cancelCadence, { isLoading: isCanceling }] = useCancelCadenceMutation();
	const [replyOpen, setReplyOpen] = useState(false);
	const cadence = playbook.cadence;
	const [key, setKey] = useState(cadence?.key ?? playbook.suggestion.key);
	useEffect(() => setKey(cadence?.key ?? playbook.suggestion.key), [cadence?.key, playbook.suggestion.key]);

	const options = playbook.cadences.map((c) => {
		const needsMeeting = c.anchor === "meeting" && !playbook.hasUpcomingMeeting;
		const suggested = c.key === playbook.suggestion.key;
		return (
			<MenuItem key={c.key} value={c.key} disabled={needsMeeting}>
				{c.name}
				{suggested ? " (sugerida)" : ""}
				{needsMeeting ? " · agende a reunião" : ""}
			</MenuItem>
		);
	});
	const selector = (
		<TextField
			select
			size="small"
			label={cadence ? "Trocar cadência" : "Cadência"}
			value={key}
			onChange={(e) => setKey(e.target.value)}
			className="min-w-64"
		>
			{options}
		</TextField>
	);

	if (!cadence) {
		const description = playbook.cadences.find((c) => c.key === key)?.description;
		return (
			<div className="space-y-2">
				<Typography variant="body2">
					Sem cadência em andamento. Sugestão: <strong>{playbook.suggestion.reason.toLowerCase()}</strong>.
				</Typography>
				<div className="flex flex-wrap items-center gap-2">
					{selector}
					<Button
						variant="contained"
						startIcon={<Repeat size={16} strokeWidth={1.5} />}
						loading={isStarting}
						onClick={() => run(() => startCadence({ id: lead.id, key }).unwrap(), "Cadência iniciada")}
						data-cy="lead-action-cadence"
					>
						Iniciar cadência
					</Button>
				</div>
				{description && (
					<Typography variant="caption" color="text.secondary" component="p">
						{description}
					</Typography>
				)}
			</div>
		);
	}

	const touch = cadence.today ?? cadence.next;
	const meetingCadence = cadence.anchor === "meeting";
	const switchTo = cadence.switchTo;

	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-center gap-2">
				<Chip
					size="small"
					color="primary"
					label={`Toque ${Math.min(cadence.doneCount + 1, cadence.totalCount)} de ${cadence.totalCount}`}
				/>
				<Typography variant="body2" className="font-medium">
					{cadence.today
						? `Hoje: ${cadence.today.title}`
						: cadence.next
							? `Próximo toque em ${formatShortDate(cadence.next.dueAt)}: ${cadence.next.title}`
							: "Todos os toques foram feitos"}
				</Typography>
				<Typography variant="caption" color="text.secondary">
					{cadence.doneCount} de {cadence.totalCount} toques feitos · iniciada em {formatShortDate(cadence.startedAt)}
				</Typography>
			</div>

			{switchTo && (
				<Alert
					severity="info"
					data-cy="cadence-switch-suggestion"
					action={
						<Button
							size="small"
							color="inherit"
							loading={isStarting}
							onClick={() =>
								run(
									() => startCadence({ id: lead.id, key: switchTo.key, replace: true }).unwrap(),
									`Cadência trocada para "${switchTo.name}"`,
								)
							}
						>
							Trocar
						</Button>
					}
				>
					A situação mudou: {switchTo.reason.toLowerCase()}. Sugestão: trocar para <strong>{switchTo.name}</strong>.
				</Alert>
			)}

			{cadence.finished && (
				<Alert
					severity={meetingCadence ? "info" : "warning"}
					action={
						meetingCadence ? undefined : (
							<Button size="small" color="inherit" onClick={() => dialogs.openLose(lead, "Sem resposta")}>
								Marcar como perdido
							</Button>
						)
					}
				>
					{meetingCadence
						? "A reunião já passou. Se ele faltou, troque para a cadência de recuperação."
						: 'A cadência terminou sem resposta. Sugestão: marcar como perdido com motivo "Sem resposta" ou mover para nutrição.'}
				</Alert>
			)}

			{touch && <TouchCard key={touch.activityId} lead={lead} touch={touch} />}

			<div className="flex flex-wrap items-center gap-2">
				<Button
					variant="outlined"
					size="small"
					startIcon={<MessageSquareReply size={14} />}
					onClick={() => setReplyOpen(true)}
					data-cy="lead-action-cadence-reply"
				>
					Ele respondeu
				</Button>
				<Button
					size="small"
					color="inherit"
					loading={isCanceling}
					onClick={() => run(() => cancelCadence(lead.id).unwrap(), "Cadência cancelada")}
				>
					Cancelar cadência
				</Button>
			</div>

			<div className="flex flex-wrap items-center gap-2">
				{selector}
				<Button
					size="small"
					variant="outlined"
					color="inherit"
					disabled={key === cadence.key}
					loading={isStarting}
					onClick={() => run(() => startCadence({ id: lead.id, key, replace: true }).unwrap(), "Cadência trocada")}
				>
					Trocar
				</Button>
			</div>
			<CadenceReplyDialog lead={lead} open={replyOpen} onClose={() => setReplyOpen(false)} />
		</div>
	);
}

/** Toque da vez: a mensagem sugerida pode ser ajustada antes de copiar, abrir no WhatsApp ou marcar como feita. */
function TouchCard({ lead, touch }: { lead: Lead; touch: CadenceTouch }) {
	const run = useRun();
	const [completeTouch, { isLoading: isCompleting }] = useCompleteCadenceTouchMutation();
	const [skipTouch, { isLoading: isSkipping }] = useSkipCadenceTouchMutation();
	const [postponeTouch] = usePostponeCadenceTouchMutation();
	const [message, setMessage] = useState(touch.message);
	const [postponeAnchor, setPostponeAnchor] = useState<HTMLElement | null>(null);
	const channel = CHANNEL_META[touch.channel];
	const ChannelIcon = channel?.icon ?? MessageCircle;
	const edited = message !== touch.message;
	const waHref = lead.phone ? `${whatsappLink(lead.phone)}?text=${encodeURIComponent(message)}` : undefined;

	const postpone = (days: number) => {
		setPostponeAnchor(null);
		const dueAt = new Date();
		dueAt.setDate(dueAt.getDate() + days);
		dueAt.setHours(9, 0, 0, 0);
		run(
			() => postponeTouch({ leadId: lead.id, dueAt: dueAt.toISOString() }).unwrap(),
			`Toque adiado para ${formatShortDate(dueAt.toISOString())}`,
		);
	};

	return (
		<Box className="rounded-lg p-3 space-y-2" sx={{ backgroundColor: "action.hover" }}>
			<div className="flex items-center gap-2">
				<ChannelIcon size={16} strokeWidth={1.5} aria-hidden />
				<Typography variant="caption" color="text.secondary">
					{channel?.label}
					{touch.overdue ? " · atrasado" : ""}
					{edited ? " · mensagem ajustada" : ""}
				</Typography>
				{edited && (
					<Button size="small" color="inherit" className="ml-auto" onClick={() => setMessage(touch.message)}>
						Voltar ao texto sugerido
					</Button>
				)}
			</div>
			<TextField
				value={message}
				onChange={(e) => setMessage(e.target.value)}
				multiline
				minRows={2}
				fullWidth
				size="small"
				label="Mensagem (ajuste ao contexto da conversa)"
				data-cy="cadence-touch-message"
			/>
			<div className="flex flex-wrap items-center gap-2">
				<Button
					variant="outlined"
					color="inherit"
					size="small"
					startIcon={<Copy size={14} />}
					onClick={() => run(() => navigator.clipboard.writeText(message), "Mensagem copiada")}
				>
					Copiar
				</Button>
				<Button
					variant="outlined"
					color="success"
					size="small"
					startIcon={<MessageCircle size={14} />}
					href={waHref ?? "#"}
					target="_blank"
					rel="noreferrer"
					disabled={!waHref}
					title={lead.phone ? undefined : "Lead sem telefone"}
				>
					Abrir no WhatsApp
				</Button>
				<Button
					variant="contained"
					size="small"
					startIcon={<Check size={14} />}
					loading={isCompleting}
					onClick={() =>
						run(
							() => completeTouch({ leadId: lead.id, message: message.trim() || null }).unwrap(),
							"Toque registrado. O próximo conta a partir de hoje.",
						)
					}
					data-cy="lead-action-cadence-done"
				>
					Feito
				</Button>
				<Button
					size="small"
					color="inherit"
					startIcon={<CalendarClock size={14} />}
					onClick={(e) => setPostponeAnchor(e.currentTarget)}
				>
					Adiar
				</Button>
				<Menu anchorEl={postponeAnchor} open={!!postponeAnchor} onClose={() => setPostponeAnchor(null)}>
					<MenuItem dense onClick={() => postpone(1)}>
						Amanhã
					</MenuItem>
					<MenuItem dense onClick={() => postpone(2)}>
						Em 2 dias
					</MenuItem>
					<MenuItem dense onClick={() => postpone(7)}>
						Em 1 semana
					</MenuItem>
				</Menu>
				<Button
					size="small"
					color="inherit"
					startIcon={<SkipForward size={14} />}
					loading={isSkipping}
					onClick={() => run(() => skipTouch(lead.id).unwrap(), "Toque pulado")}
					title="Este toque não faz sentido para este lead: segue para o próximo"
				>
					Pular
				</Button>
			</div>
		</Box>
	);
}

/** "Ele respondeu": encerra a cadência e já define o próximo passo, para o lead não ficar sem ação. */
function CadenceReplyDialog({ lead, open, onClose }: { lead: Lead; open: boolean; onClose: () => void }) {
	const run = useRun();
	const [replyCadence, { isLoading }] = useReplyCadenceMutation();
	const [note, setNote] = useState("");
	const [withTask, setWithTask] = useState(true);
	const [title, setTitle] = useState("Retomar contato");
	const [dueAt, setDueAt] = useState("");

	useEffect(() => {
		if (!open) return;
		const tomorrow = new Date();
		tomorrow.setDate(tomorrow.getDate() + 1);
		tomorrow.setHours(9, 0, 0, 0);
		setNote("");
		setWithTask(true);
		setTitle("Retomar contato");
		setDueAt(toLocalInput(tomorrow));
	}, [open]);

	const save = () =>
		run(async () => {
			await replyCadence({
				id: lead.id,
				note: note.trim() || null,
				nextTask:
					withTask && title.trim() && dueAt ? { title: title.trim(), dueAt: new Date(dueAt).toISOString() } : null,
			}).unwrap();
			onClose();
		}, "Resposta registrada e cadência encerrada");

	return (
		<Dialog open={open} onClose={isLoading ? undefined : onClose} maxWidth="xs" data-cy="cadence-reply-dialog">
			<DialogTitle onClose={onClose} subtitle={lead.companyName ?? lead.name}>
				Ele respondeu
			</DialogTitle>
			<DialogContent>
				<div className="space-y-3 pt-1">
					<TextField
						label="O que ele disse"
						value={note}
						onChange={(e) => setNote(e.target.value)}
						multiline
						minRows={2}
						fullWidth
						size="small"
						autoFocus
					/>
					<FormControlLabel
						control={<Checkbox checked={withTask} onChange={(e) => setWithTask(e.target.checked)} />}
						label="Criar tarefa de próximo passo"
					/>
					{withTask ? (
						<div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
							<TextField
								label="Tarefa"
								value={title}
								onChange={(e) => setTitle(e.target.value)}
								size="small"
								fullWidth
							/>
							<TextField
								label="Quando"
								type="datetime-local"
								value={dueAt}
								onChange={(e) => setDueAt(e.target.value)}
								size="small"
								fullWidth
								slotProps={{ inputLabel: { shrink: true } }}
							/>
						</div>
					) : (
						<Typography variant="caption" color="text.secondary" component="p">
							Sem tarefa nova, o lead precisa já ter uma tarefa ou reunião agendada. Se a conversa avançou para a
							demonstração, use Agendar reunião.
						</Typography>
					)}
				</div>
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose} disabled={isLoading}>
					Cancelar
				</Button>
				<Button onClick={save} loading={isLoading} disabled={withTask && (!title.trim() || !dueAt)}>
					Registrar resposta
				</Button>
			</DialogActions>
		</Dialog>
	);
}

/** Date → valor de <input type="datetime-local"> no horário local. */
function toLocalInput(date: Date) {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function ScriptSection({ lead, playbook }: { lead: Lead; playbook: LeadPlaybook }) {
	const run = useRun();
	const [toggleScript] = useToggleLeadScriptItemMutation();
	const [toggleTrial] = useToggleChecklistItemMutation();

	if (lead.stage === "TRIAL") {
		const trial = lead.trial;
		if (!trial) {
			return (
				<Typography variant="body2" color="text.secondary">
					Inicie o trial para ver o roteiro (5 a 7 dias).
				</Typography>
			);
		}
		return (
			<div>
				<Typography variant="caption" color="text.secondary" component="p" className="mb-1">
					Roteiro do trial (o mesmo da aba Trial)
				</Typography>
				{trial.checklist.map((item) => (
					<div key={item.id} className="flex items-start gap-1">
						<Checkbox
							size="small"
							checked={item.done}
							slotProps={{ input: { "aria-label": item.title } }}
							onChange={(e) =>
								run(
									() =>
										toggleTrial({
											trialId: trial.id,
											itemId: item.id,
											leadId: lead.id,
											done: e.target.checked,
										}).unwrap(),
									e.target.checked ? "Item concluído" : "Item reaberto",
								)
							}
						/>
						<Typography variant="body2" className="pt-2">
							D{item.dayOffset} · {item.title}
						</Typography>
					</div>
				))}
			</div>
		);
	}

	const script = playbook.script;
	if (!script || script.items.length === 0) {
		return (
			<Typography variant="body2" color="text.secondary">
				Sem roteiro para esta etapa.
			</Typography>
		);
	}
	const checked = new Set(script.checked);
	const done = script.items.filter((i) => checked.has(i.id)).length;
	return (
		<div>
			<Typography variant="caption" color="text.secondary" component="p" className="mb-1">
				{script.title} · {done} de {script.items.length}
			</Typography>
			{script.items.map((item) => (
				<div key={item.id} className="flex items-start gap-1">
					<Checkbox
						size="small"
						checked={checked.has(item.id)}
						slotProps={{ input: { "aria-label": item.text } }}
						onChange={(e) =>
							run(
								() => toggleScript({ leadId: lead.id, itemId: item.id, done: e.target.checked }).unwrap(),
								e.target.checked ? "Item concluído" : "Item reaberto",
							)
						}
					/>
					<span className="pt-2">
						<Typography variant="body2">{item.text}</Typography>
						{item.hint && (
							<Typography variant="caption" color="text.secondary" component="p">
								{item.hint}
							</Typography>
						)}
					</span>
				</div>
			))}
		</div>
	);
}

function ObjectionsSection({ lead, playbook }: { lead: Lead; playbook: LeadPlaybook }) {
	const run = useRun();
	const [logObjection, { isLoading }] = useLogLeadObjectionMutation();
	const [openId, setOpenId] = useState<number | null>(null);
	const fill = (text: string) =>
		text.replace(/\{(nome|empresa|vendedor|indicador)\}/g, (_, k: keyof LeadPlaybook["vars"]) => playbook.vars[k]);

	if (playbook.objections.length === 0) {
		return (
			<Typography variant="body2" color="text.secondary">
				Nenhuma objeção cadastrada para esta etapa.
			</Typography>
		);
	}
	return (
		<div className="divide-y" style={{ borderColor: "inherit" }}>
			{playbook.objections.map((objection) => {
				const isOpen = openId === objection.id;
				return (
					<div key={objection.id} className="py-2">
						<button
							type="button"
							className="w-full flex items-center gap-2 text-left cursor-pointer"
							onClick={() => setOpenId(isOpen ? null : objection.id)}
							aria-expanded={isOpen}
						>
							<span className="flex-1 min-w-0">
								<Typography variant="body2" className="font-medium">
									{objection.title}
								</Typography>
								{objection.customerSays && (
									<Typography variant="caption" color="text.secondary" component="p">
										{objection.customerSays}
									</Typography>
								)}
							</span>
							{objection.usedOnLead > 0 && (
								<Chip size="small" variant="outlined" label={`registrada ${objection.usedOnLead}x`} />
							)}
							{isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
						</button>
						<Collapse in={isOpen} unmountOnExit>
							<div className="pt-2 space-y-2">
								<Typography variant="body2" className="whitespace-pre-wrap">
									{fill(objection.response)}
								</Typography>
								<Button
									size="small"
									variant="outlined"
									loading={isLoading}
									onClick={() =>
										run(
											() => logObjection({ leadId: lead.id, objectionId: objection.id }).unwrap(),
											objection.feature
												? `Objeção registrada (e "${objection.feature}" em funcionalidades pedidas)`
												: "Objeção registrada no lead",
										)
									}
								>
									Usei esta resposta
								</Button>
							</div>
						</Collapse>
					</div>
				);
			})}
		</div>
	);
}
