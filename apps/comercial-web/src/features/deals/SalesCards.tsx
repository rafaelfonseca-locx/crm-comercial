import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useNotify } from "@/hooks/useNotify";
import { useUpdateDealMutation } from "@/store/api/endpoints";
import {
	useAddObjectionMutation,
	useCancelCadenceMutation,
	useDeleteObjectionMutation,
	useGetCadencesQuery,
	useGetDealPlaybookQuery,
	useGetEventsQuery,
	useGetPartnersQuery,
	useGetTouchMessageQuery,
	useGetTrialQuery,
	usePostponeTouchMutation,
	useRespondCadenceMutation,
	useResumeCadenceMutation,
	useSkipTouchMutation,
	useStartCadenceMutation,
	useStartTrialMutation,
	useUpdateObjectionMutation,
	useUpdateTrialMutation,
} from "@/store/api/salesApi";
import type { DealDetail, TrialStatus } from "@/store/api/types";
import { useAppSelector } from "@/store/hooks";
import { formatShortDate, whatsappLink } from "@/utils/formatters";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import FormControlLabel from "@mui/material/FormControlLabel";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { ChevronDown, ChevronUp, FileText, Trash2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { SimpleSelect, toNumber } from "./components";

function CardShell({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
	return (
		<Paper variant="outlined" className="p-4 space-y-3 min-w-0">
			<div className="flex items-center justify-between gap-2 flex-wrap">
				<Typography variant="subtitle2" className="font-bold">
					{title}
				</Typography>
				{action}
			</div>
			{children}
		</Paper>
	);
}

const CHANNEL: Record<string, string> = { CALL: "Ligação", WHATSAPP: "WhatsApp", EMAIL: "E-mail" };

// ---------------------------------------------------------------- Cadência

function MessageDialog({ cadenceId, onClose }: { cadenceId: string; onClose: () => void }) {
	const notify = useNotify();
	const { data } = useGetTouchMessageQuery(cadenceId, { refetchOnMountOrArgChange: true });
	const msg = data?.data;
	const [text, setText] = useState("");
	useEffect(() => setText(msg?.message ?? ""), [msg?.message]);
	const copy = async () => {
		await navigator.clipboard.writeText(text);
		notify.success("Mensagem copiada");
	};
	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose} subtitle={msg ? `${CHANNEL[msg.channel]} · montada agora, pode editar` : ""}>
				{msg?.title ?? "Mensagem"}
			</DialogTitle>
			<DialogContent>
				<TextField value={text} onChange={(e) => setText(e.target.value)} multiline minRows={6} fullWidth />
			</DialogContent>
			<DialogActions className="flex-wrap gap-1">
				<Button onClick={copy}>Copiar</Button>
				{msg?.channel === "WHATSAPP" && msg.phone && (
					<Button
						variant="contained"
						href={`${whatsappLink(msg.phone)}?text=${encodeURIComponent(text)}`}
						target="_blank"
						rel="noreferrer"
					>
						Abrir no WhatsApp
					</Button>
				)}
				{msg?.channel === "EMAIL" && msg.email && (
					<Button variant="contained" href={`mailto:${msg.email}?body=${encodeURIComponent(text)}`}>
						Abrir e-mail
					</Button>
				)}
			</DialogActions>
		</Dialog>
	);
}

function RespondDialog({ cadenceId, onClose }: { cadenceId: string; onClose: () => void }) {
	const notify = useNotify();
	const [note, setNote] = useState("");
	const [title, setTitle] = useState("");
	const [dueAt, setDueAt] = useState("");
	const [type, setType] = useState<string | null>("MEETING");
	const [respond, { isLoading }] = useRespondCadenceMutation();
	const save = async () => {
		try {
			await respond({
				id: cadenceId,
				note: note || null,
				nextStep: { title, dueAt: new Date(dueAt).toISOString(), type: type ?? "TASK" },
			}).unwrap();
			notify.success("Resposta registrada e próximo passo agendado");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose} subtitle="A cadência para e o próximo passo vira uma tarefa">
				O cliente respondeu
			</DialogTitle>
			<DialogContent className="space-y-3">
				<TextField
					label="O que o cliente disse"
					value={note}
					onChange={(e) => setNote(e.target.value)}
					multiline
					minRows={2}
					fullWidth
					size="small"
				/>
				<Typography variant="subtitle2" className="font-bold">
					Próximo passo (obrigatório)
				</Typography>
				<div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
					<SimpleSelect
						label="Tipo"
						value={type}
						onChange={setType}
						options={[
							{ value: "MEETING", label: "Reunião" },
							{ value: "CALL", label: "Ligação" },
							{ value: "WHATSAPP", label: "WhatsApp" },
							{ value: "EMAIL", label: "E-mail" },
							{ value: "TASK", label: "Tarefa" },
						]}
					/>
					<TextField
						label="O quê"
						value={title}
						onChange={(e) => setTitle(e.target.value)}
						size="small"
						className="sm:col-span-2"
					/>
				</div>
				<TextField
					type="datetime-local"
					label="Quando"
					value={dueAt}
					onChange={(e) => setDueAt(e.target.value)}
					size="small"
					fullWidth
					slotProps={{ inputLabel: { shrink: true } }}
				/>
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose}>Cancelar</Button>
				<Button variant="contained" onClick={save} disabled={isLoading || !title.trim() || !dueAt}>
					Registrar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

/** Cadência de follow-up: um toque por vez, troca em um clique, "respondeu" pede o próximo passo. */
export function CadenceCard({ deal }: { deal: DealDetail }) {
	const notify = useNotify();
	const { data } = useGetCadencesQuery(deal.id);
	const [start, { isLoading: starting }] = useStartCadenceMutation();
	const [skip] = useSkipTouchMutation();
	const [postpone] = usePostponeTouchMutation();
	const [cancel] = useCancelCadenceMutation();
	const [resume] = useResumeCadenceMutation();
	const [messageOpen, setMessageOpen] = useState(false);
	const [respondOpen, setRespondOpen] = useState(false);
	const [choosing, setChoosing] = useState(false);
	const [postponeTo, setPostponeTo] = useState("");
	const summary = data?.data;
	if (!summary || deal.status === "WON" || deal.status === "DECLINED") return null;
	const { active, suggestion, definitions } = summary;
	const suggested = definitions.find((d) => d.key === suggestion);
	const open = active?.activities.find((a) => !a.completedAt) ?? null;
	const paused = active?.pausedUntil && new Date(active.pausedUntil) > new Date() ? active.pausedUntil : null;

	const run = async (fn: () => Promise<unknown>, message: string) => {
		try {
			await fn();
			notify.success(message);
		} catch (err) {
			notify.apiError(err);
		}
	};
	const startKey = (key: string) =>
		run(
			async () => {
				await start({ dealId: deal.id, key }).unwrap();
				setChoosing(false);
			},
			active ? "Cadência trocada" : "Cadência iniciada",
		);

	return (
		<CardShell
			title="Cadência de follow-up"
			action={
				<Button size="small" onClick={() => setChoosing((v) => !v)}>
					{active ? "Trocar" : "Escolher"}
				</Button>
			}
		>
			{messageOpen && active && <MessageDialog cadenceId={active.id} onClose={() => setMessageOpen(false)} />}
			{respondOpen && active && <RespondDialog cadenceId={active.id} onClose={() => setRespondOpen(false)} />}
			{!active && suggested && !choosing && (
				<div className="rounded border border-sky-500/40 bg-sky-500/5 p-3 space-y-2">
					<Typography variant="body2">
						Sugestão: <b>{suggested.name}</b>. {suggested.description}
					</Typography>
					<Button size="small" variant="contained" onClick={() => startKey(suggested.key)} disabled={starting}>
						Iniciar
					</Button>
				</div>
			)}
			{!active && !suggested && !choosing && (
				<Typography variant="body2" color="text.secondary">
					Nenhuma cadência ativa.
				</Typography>
			)}
			<Collapse in={choosing} unmountOnExit>
				<div className="flex flex-col gap-1">
					{definitions.map((d) => (
						<button
							type="button"
							key={d.key}
							disabled={starting || active?.key === d.key}
							onClick={() => startKey(d.key)}
							className="text-left rounded p-2 hover:bg-gray-500/10 disabled:opacity-50"
						>
							<div className="text-sm font-semibold">{d.name}</div>
							<div className="text-xs opacity-70">{d.description}</div>
						</button>
					))}
				</div>
			</Collapse>
			{active && (
				<div className="space-y-2">
					<div className="flex items-center justify-between gap-2 text-sm">
						<b className="truncate">{active.name}</b>
						<span className="whitespace-nowrap">
							{active.doneSteps} de {active.totalSteps} feitos
						</span>
					</div>
					<LinearProgress variant="determinate" value={(active.doneSteps / active.totalSteps) * 100} />
					{paused && (
						<div className="flex items-center justify-between gap-2 rounded border border-amber-500/40 bg-amber-500/5 p-2">
							<Typography variant="body2">
								Pausada até {formatShortDate(paused)}: {active.pausedReason?.toLowerCase() ?? "contato direto"} com o
								cliente.
							</Typography>
							<Button
								size="small"
								onClick={() => run(() => resume(active.id).unwrap(), "Cadência retomada")}
								className="shrink-0"
							>
								Retomar
							</Button>
						</div>
					)}
					{open && (
						<div className="rounded bg-gray-500/10 p-2 space-y-2">
							<div className="text-sm">
								<b>Agora:</b> {open.title?.replace(/^.*?: /, "")}
								<div className="text-xs opacity-70">
									{CHANNEL[open.type] ?? open.type} · até {formatShortDate(open.dueAt)}
								</div>
							</div>
							<div className="flex flex-wrap gap-1">
								<Button size="small" variant="outlined" onClick={() => setMessageOpen(true)}>
									Ver mensagem
								</Button>
								<Button size="small" onClick={() => run(() => skip(active.id).unwrap(), "Toque pulado")}>
									Pular
								</Button>
								<TextField
									type="date"
									size="small"
									value={postponeTo}
									onChange={(e) => setPostponeTo(e.target.value)}
									className="w-36"
									slotProps={{ htmlInput: { "aria-label": "Adiar para" } }}
								/>
								<Button
									size="small"
									disabled={!postponeTo}
									onClick={() =>
										run(async () => {
											await postpone({ id: active.id, dueAt: `${postponeTo}T12:00:00-03:00` }).unwrap();
											setPostponeTo("");
										}, "Toque adiado")
									}
								>
									Adiar
								</Button>
							</div>
							<Typography variant="caption" color="text.secondary" component="p">
								Marque a tarefa como feita na linha do tempo: o próximo toque é criado contando a partir dali.
							</Typography>
						</div>
					)}
					<div className="flex flex-wrap gap-1">
						<Button size="small" variant="contained" color="success" onClick={() => setRespondOpen(true)}>
							Cliente respondeu
						</Button>
						<Button
							size="small"
							color="inherit"
							onClick={() => run(() => cancel({ id: active.id }).unwrap(), "Cadência cancelada")}
						>
							Cancelar cadência
						</Button>
					</div>
				</div>
			)}
			{summary.history.length > 0 && (
				<Typography variant="caption" color="text.secondary" component="div">
					Anteriores:{" "}
					{summary.history
						.slice(0, 3)
						.map((h) => `${h.name} (${h.endedReason ?? h.status.toLowerCase()})`)
						.join(" · ")}
				</Typography>
			)}
		</CardShell>
	);
}

// ---------------------------------------------------------------- Trial

const TRIAL_STATUS: Record<TrialStatus, string> = {
	ACTIVE: "Em andamento",
	CONVERTED: "Convertido",
	NOT_CONVERTED: "Não converteu",
	CANCELED: "Cancelado",
};

/** Trial do Sistema LocX RE (aparece para a linha Sistema ou quando já existe um trial). */
export function TrialCard({ deal }: { deal: DealDetail }) {
	const notify = useNotify();
	const { data } = useGetTrialQuery(deal.id);
	const [startTrial, { isLoading }] = useStartTrialMutation();
	const [update] = useUpdateTrialMutation();
	const [days, setDays] = useState<string | null>("7");
	const trial = data?.data;
	if (!trial && deal.service.line !== "Sistema") return null;
	const run = async (fn: () => Promise<unknown>, message: string) => {
		try {
			await fn();
			notify.success(message);
		} catch (err) {
			notify.apiError(err);
		}
	};
	if (!trial || trial.status !== "ACTIVE")
		return (
			<CardShell title="Trial do sistema">
				{trial && (
					<Typography variant="body2">
						Último trial: <b>{TRIAL_STATUS[trial.status]}</b> ({formatShortDate(trial.startsAt)} a{" "}
						{formatShortDate(trial.endsAt)})
					</Typography>
				)}
				<div className="flex gap-2 items-center">
					<SimpleSelect
						label="Duração"
						value={days}
						onChange={setDays}
						options={[7, 8, 9, 10].map((n) => ({ value: String(n), label: `${n} dias` }))}
						className="w-32"
						fullWidth={false}
					/>
					<Button
						variant="contained"
						size="small"
						disabled={isLoading}
						onClick={() =>
							run(
								() => startTrial({ dealId: deal.id, days: Number(days ?? 7) }).unwrap(),
								"Trial iniciado: roteiro D0, D1, D2 criado",
							)
						}
					>
						Iniciar trial
					</Button>
				</div>
			</CardShell>
		);
	const total = new Date(trial.endsAt).getTime() - new Date(trial.startsAt).getTime();
	const elapsed = Math.min(total, Math.max(0, Date.now() - new Date(trial.startsAt).getTime()));
	const dayN = Math.floor(elapsed / 86_400_000);
	return (
		<CardShell
			title="Trial do sistema"
			action={<Chip size="small" color="info" label={`Dia ${dayN} de ${Math.round(total / 86_400_000)}`} />}
		>
			<LinearProgress variant="determinate" value={(elapsed / total) * 100} />
			<Typography variant="body2">
				{formatShortDate(trial.startsAt)} a {formatShortDate(trial.endsAt)}
			</Typography>
			<FormControlLabel
				control={
					<Checkbox
						size="small"
						checked={trial.accessed}
						onChange={(e) =>
							run(() => update({ id: trial.id, accessed: e.target.checked }).unwrap(), "Trial atualizado")
						}
					/>
				}
				label={trial.accessed ? `Cliente acessou (${formatShortDate(trial.accessedAt)})` : "Cliente acessou o sistema?"}
			/>
			<div className="flex flex-wrap gap-1">
				<Button
					size="small"
					variant="contained"
					color="success"
					onClick={() => run(() => update({ id: trial.id, status: "CONVERTED" }).unwrap(), "Trial convertido")}
				>
					Converteu
				</Button>
				<Button
					size="small"
					color="warning"
					onClick={() => run(() => update({ id: trial.id, status: "NOT_CONVERTED" }).unwrap(), "Registrado")}
				>
					Não converteu
				</Button>
				<Button
					size="small"
					onClick={() =>
						run(
							() =>
								update({
									id: trial.id,
									endsAt: new Date(new Date(trial.endsAt).getTime() + 3 * 86_400_000).toISOString(),
								}).unwrap(),
							"Trial prorrogado por 3 dias",
						)
					}
				>
					Prorrogar 3 dias
				</Button>
			</div>
		</CardShell>
	);
}

// ---------------------------------------------------------------- Playbook

/** Roteiros e dicas da etapa, objeções com resposta e registro das objeções ouvidas. */
export function PlaybookCard({ deal }: { deal: DealDetail }) {
	const notify = useNotify();
	const { data } = useGetDealPlaybookQuery(deal.id);
	const [add] = useAddObjectionMutation();
	const [updateObjection] = useUpdateObjectionMutation();
	const [remove] = useDeleteObjectionMutation();
	const [openId, setOpenId] = useState<number | null>(null);
	const [chosen, setChosen] = useState<string | null>(null);
	const [other, setOther] = useState("");
	const [showMore, setShowMore] = useState(false);
	const playbook = data?.data;
	if (!playbook) return null;
	const register = async () => {
		try {
			await add({
				dealId: deal.id,
				playbookItemId: chosen && chosen !== "other" ? Number(chosen) : null,
				text: chosen === "other" ? other : null,
			}).unwrap();
			setChosen(null);
			setOther("");
			notify.success("Objeção registrada");
		} catch (err) {
			notify.apiError(err);
		}
	};
	const Item = ({ id, title, body }: { id: number; title: string; body: string }) => (
		<div className="border-b border-gray-500/15 last:border-0">
			<button
				type="button"
				onClick={() => setOpenId(openId === id ? null : id)}
				className="w-full flex justify-between items-center gap-2 py-1.5 text-sm text-left"
			>
				<span className="font-medium">{title}</span>
				{openId === id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
			</button>
			<Collapse in={openId === id}>
				<Typography variant="body2" className="whitespace-pre-line pb-2 opacity-90">
					{body}
				</Typography>
			</Collapse>
		</div>
	);
	return (
		<CardShell title="Playbook">
			{playbook.guides.length > 0 && (
				<div>
					<Typography variant="caption" color="text.secondary" className="uppercase tracking-wide">
						Para esta etapa
					</Typography>
					{playbook.guides.map((g) => (
						<Item key={g.id} {...g} />
					))}
				</div>
			)}
			{((playbook.materials?.length ?? 0) > 0 || playbook.objections.length > 0) && (
				<Button
					size="small"
					variant="text"
					onClick={() => setShowMore(!showMore)}
					endIcon={showMore ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
					aria-expanded={showMore}
				>
					{showMore ? "Esconder materiais e respostas" : "Materiais e respostas a objeções"}
				</Button>
			)}
			<Collapse in={showMore} unmountOnExit>
				<div className="space-y-3">
					{(playbook.materials?.length ?? 0) > 0 && (
						<div>
							<Typography variant="caption" color="text.secondary" className="uppercase tracking-wide">
								Materiais de apoio
							</Typography>
							{playbook.materials?.map((m) => (
								<div
									key={m.id}
									className="flex justify-between items-center gap-2 py-1.5 text-sm border-b border-gray-500/15 last:border-0"
								>
									<span className="min-w-0">
										<span className="font-medium">{m.title}</span>
										{m.body && <span className="block text-xs opacity-70 truncate">{m.body}</span>}
									</span>
									{m.url && (
										<Button size="small" href={m.url} target="_blank" rel="noopener noreferrer" className="shrink-0">
											Abrir
										</Button>
									)}
								</div>
							))}
						</div>
					)}
					{playbook.objections.length > 0 && (
						<div>
							<Typography variant="caption" color="text.secondary" className="uppercase tracking-wide">
								Objeções e respostas
							</Typography>
							{playbook.objections.map((g) => (
								<Item key={g.id} {...g} />
							))}
						</div>
					)}
				</div>
			</Collapse>
			<div className="space-y-2">
				<Typography variant="caption" color="text.secondary" className="uppercase tracking-wide">
					Objeções ouvidas neste negócio
				</Typography>
				{playbook.registered.map((o) => (
					<div key={o.id} className="flex items-center gap-1 text-sm">
						<Checkbox
							size="small"
							checked={o.resolved}
							onChange={(e) => updateObjection({ id: o.id, resolved: e.target.checked })}
							inputProps={{ "aria-label": "Contornada" }}
						/>
						<span className={`flex-1 min-w-0 break-words ${o.resolved ? "line-through opacity-60" : ""}`}>
							{o.text}
						</span>
						<button type="button" aria-label="Excluir objeção" onClick={() => remove(o.id)} className="opacity-50">
							<Trash2 size={14} />
						</button>
					</div>
				))}
				<div className="flex gap-2 items-center flex-wrap">
					<SimpleSelect
						label="Registrar objeção"
						value={chosen}
						onChange={setChosen}
						options={[
							...playbook.objections.map((o) => ({ value: String(o.id), label: o.title })),
							{ value: "other", label: "Outra…" },
						]}
						className="flex-1 min-w-40"
					/>
					{chosen === "other" && (
						<TextField
							size="small"
							label="Qual?"
							value={other}
							onChange={(e) => setOther(e.target.value)}
							className="flex-1 min-w-40"
						/>
					)}
					<Button
						size="small"
						variant="outlined"
						onClick={register}
						disabled={!chosen || (chosen === "other" && !other.trim())}
					>
						Registrar
					</Button>
				</div>
			</div>
		</CardShell>
	);
}

// ---------------------------------------------------------------- Origem, parceiro e proposta do modelo

/** Abre a proposta gerada a partir do modelo do serviço numa nova aba (para imprimir ou salvar em PDF). */
export function useOpenProposalDocument() {
	const token = useAppSelector((s) => s.auth.token);
	const notify = useNotify();
	return async (dealId: number) => {
		const tab = window.open("", "_blank");
		try {
			const res = await fetch(`${import.meta.env.VITE_API_URL ?? ""}/api/deals/${dealId}/proposal-document`, {
				headers: token ? { authorization: `Bearer ${token}` } : {},
			});
			if (!res.ok) throw new Error("Não foi possível gerar a proposta");
			const url = URL.createObjectURL(new Blob([await res.text()], { type: "text/html" }));
			if (tab) tab.location.href = url;
			else window.location.assign(url);
		} catch (err) {
			tab?.close();
			notify.apiError(err);
		}
	};
}

const touchText = (t: DealDetail["touches"][number]) =>
	[[t.source, t.medium].filter(Boolean).join(" / "), t.campaign].filter(Boolean).join(" · ") || "Sem UTM";

/** Primeiro e último ponto de contato (UTMs, página e formulário). */
function TouchSummary({ deal }: { deal: DealDetail }) {
	const touches = deal.touches ?? [];
	if (!touches.length)
		return (
			<Typography variant="body2" color="text.secondary">
				Origem: {deal.source ?? "não informada"} (sem UTMs registrados)
			</Typography>
		);
	const first = touches[0];
	const last = touches[touches.length - 1];
	const line = (label: string, t: typeof first) => (
		<Typography variant="body2" className="break-words">
			<b>{label}:</b> {touchText(t)}
			{t.conversion ? ` · ${t.conversion}` : ""}
			{t.page ? ` · ${t.page}` : ""} <span className="opacity-60">({formatShortDate(t.createdAt)})</span>
		</Typography>
	);
	return (
		<div className="space-y-1">
			{line("Primeiro toque", first)}
			{touches.length > 1 && line("Último toque", last)}
			{touches.length > 2 && (
				<Typography variant="caption" color="text.secondary">
					{touches.length} conversões no total
				</Typography>
			)}
		</div>
	);
}

export function OriginCard({ deal }: { deal: DealDetail }) {
	const notify = useNotify();
	const { data: events } = useGetEventsQuery();
	const { data: partners } = useGetPartnersQuery();
	const [update, { isLoading }] = useUpdateDealMutation();
	const openProposal = useOpenProposalDocument();
	const [percent, setPercent] = useState(
		deal.commissionPercent != null ? String(toNumber(deal.commissionPercent)) : "",
	);
	const save = async (patch: Record<string, unknown>) => {
		try {
			await update({ id: deal.id, ...patch }).unwrap();
			notify.success("Negócio atualizado");
		} catch (err) {
			notify.apiError(err);
		}
	};
	const partner = partners?.data.find((p) => p.id === deal.partnerId);
	return (
		<CardShell
			title="Origem e proposta"
			action={
				<Button
					size="small"
					variant="outlined"
					startIcon={<FileText size={14} />}
					onClick={() => openProposal(deal.id)}
				>
					Gerar proposta do modelo
				</Button>
			}
		>
			<TouchSummary deal={deal} />
			<SimpleSelect
				label="Feira ou evento"
				value={deal.eventId ? String(deal.eventId) : null}
				onChange={(v) => save({ eventId: v ? Number(v) : null })}
				options={(events?.data ?? []).map((e) => ({
					value: String(e.id),
					label: `${e.name}${e.startsAt ? ` (${formatShortDate(e.startsAt)})` : ""}`,
				}))}
				emptyLabel="Nenhum"
				disabled={isLoading}
			/>
			<SimpleSelect
				label="Parceiro"
				value={deal.partnerId ? String(deal.partnerId) : null}
				onChange={(v) => save({ partnerId: v ? Number(v) : null })}
				options={(partners?.data ?? []).map((p) => ({ value: String(p.id), label: p.name }))}
				emptyLabel="Nenhum"
				disabled={isLoading}
			/>
			{deal.partnerId && (
				<div className="flex gap-2 items-center">
					<TextField
						size="small"
						type="number"
						label="Comissão (%)"
						value={percent}
						onChange={(e) => setPercent(e.target.value)}
						placeholder={partner ? String(toNumber(partner.commissionPercent)) : ""}
						helperText={partner ? `Padrão do parceiro: ${toNumber(partner.commissionPercent)}%` : undefined}
						className="flex-1"
					/>
					<Button size="small" onClick={() => save({ commissionPercent: percent === "" ? null : Number(percent) })}>
						Salvar
					</Button>
				</div>
			)}
		</CardShell>
	);
}
