import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { SimpleSelect } from "@/features/deals/components";
import { CHANNEL_LABELS, OUTCOME_LABELS, PROSPECT_STATUS_META, toOptions } from "@/features/growth/constants";
import { WhatsAppOutreachCard } from "@/features/outreach/WhatsAppOutreachCard";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { useGetServicesQuery, useGetUsersQuery } from "@/store/api/endpoints";
import {
	useAddAttemptMutation,
	useBulkProspectsMutation,
	useCreateProspectMutation,
	useGetProspectQuery,
	useGetProspectsQuery,
	useHandoffProspectMutation,
	useUpdateProspectMutation,
} from "@/store/api/growthApi";
import type { AttemptChannel, AttemptOutcome, ProspectStatus } from "@/store/api/types";
import { formatShortDate, timeAgo } from "@/utils/formatters";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { CalendarDays, ClipboardPaste, EllipsisVertical, Plus, Search, Telescope } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

function ProspectStatusChip({ status }: { status: ProspectStatus }) {
	const meta = PROSPECT_STATUS_META[status];
	return <Chip size="small" label={meta.label} sx={{ backgroundColor: `${meta.color}22`, color: meta.color }} />;
}

const activeUsers = (users?: { id: string; name: string; active: boolean }[]) =>
	(users ?? []).filter((u) => u.active).map((u) => ({ value: u.id, label: u.name }));

function ProspectDialog({ id, onClose }: { id: number; onClose: () => void }) {
	const notify = useNotify();
	const { data, isLoading } = useGetProspectQuery(id);
	const { data: users } = useGetUsersQuery();
	const { data: services } = useGetServicesQuery();
	const [addAttempt, { isLoading: saving }] = useAddAttemptMutation();
	const [handoff, { isLoading: handing }] = useHandoffProspectMutation();
	const [update] = useUpdateProspectMutation();
	const [channel, setChannel] = useState<AttemptChannel>("CALL");
	const [outcome, setOutcome] = useState<AttemptOutcome>("NO_ANSWER");
	const [note, setNote] = useState("");
	const [nextAt, setNextAt] = useState("");
	const [executiveId, setExecutiveId] = useState<string | null>(null);
	const [serviceId, setServiceId] = useState<string | null>(null);
	const [handoffNote, setHandoffNote] = useState("");
	const [details, setDetails] = useState(false);
	const [handingOff, setHandingOff] = useState(false);
	const prospect = data?.data;

	const register = async () => {
		try {
			await addAttempt({ id, channel, outcome, note: note || null, nextAttemptAt: nextAt || null }).unwrap();
			setNote("");
			setNextAt("");
			notify.success("Tentativa registrada");
		} catch (err) {
			notify.apiError(err);
		}
	};
	const chosenExecutive = executiveId ?? prospect?.executive?.id ?? null;
	const chosenService = serviceId ?? (prospect?.service ? String(prospect.service.id) : null);
	const pass = async () => {
		if (!chosenExecutive || !chosenService) return;
		try {
			const res = await handoff({
				id,
				executiveId: chosenExecutive,
				serviceId: Number(chosenService),
				note: handoffNote || null,
			}).unwrap();
			notify.success(`Passado ao executivo. Negócio #${res.data.dealId} criado no pré-atendimento.`);
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	const discard = async () => {
		const reason = window.prompt("Motivo do descarte");
		if (reason === null) return;
		try {
			await update({ id, status: "DISCARDED", discardReason: reason || null }).unwrap();
			notify.success("Prospect descartado");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<Dialog open onClose={onClose} maxWidth="md">
			<DialogTitle
				onClose={onClose}
				subtitle={prospect ? `${prospect.company.segment ?? "Sem segmento"} · ${prospect.category ?? "Sem lista"}` : ""}
			>
				{prospect?.company.name ?? "Prospect"}
			</DialogTitle>
			<DialogContent>
				{isLoading || !prospect ? (
					<LoadingContent />
				) : (
					<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
						<div className="space-y-3">
							<div className="flex items-center gap-2">
								<ProspectStatusChip status={prospect.status} />
								{prospect.deal && (
									<Link to={`/negocios/${prospect.deal.id}`} className="text-sm underline">
										Ver negócio
									</Link>
								)}
							</div>
							<Typography variant="body2">
								<b>Contato:</b>{" "}
								{prospect.contact
									? [prospect.contact.name, prospect.contact.jobTitle, prospect.contact.phone, prospect.contact.email]
											.filter(Boolean)
											.join(" · ")
									: "não informado"}
							</Typography>
							{prospect.notes && (
								<Typography variant="body2" className="whitespace-pre-line">
									<b>Observações:</b> {prospect.notes}
								</Typography>
							)}
							<WhatsAppOutreachCard
								kind="prospects"
								id={prospect.id}
								research={prospect.company.aiResearch}
								researchAt={prospect.company.aiResearchAt}
								message={prospect.aiMessage}
								messageAt={prospect.aiMessageAt}
								contacts={prospect.contact ? [prospect.contact] : []}
							/>
							<Divider />
							<Typography variant="subtitle2" className="font-bold">
								Registrar tentativa
							</Typography>
							<div className="grid grid-cols-2 gap-2">
								<SimpleSelect
									label="Resultado"
									value={outcome}
									onChange={(v) => setOutcome((v ?? "NO_ANSWER") as AttemptOutcome)}
									options={toOptions(OUTCOME_LABELS)}
								/>
								<TextField
									type="date"
									label="Próxima tentativa"
									value={nextAt}
									onChange={(e) => setNextAt(e.target.value)}
									size="small"
									slotProps={{ inputLabel: { shrink: true } }}
								/>
							</div>
							{details && (
								<>
									<SimpleSelect
										label="Canal"
										value={channel}
										onChange={(v) => setChannel((v ?? "CALL") as AttemptChannel)}
										options={toOptions(CHANNEL_LABELS)}
									/>
									<TextField
										label="Anotação"
										value={note}
										onChange={(e) => setNote(e.target.value)}
										size="small"
										fullWidth
										multiline
										minRows={2}
									/>
								</>
							)}
							<div className="flex gap-2 items-center">
								<Button variant="contained" onClick={register} disabled={saving}>
									Registrar
								</Button>
								{!details && (
									<Button size="small" onClick={() => setDetails(true)}>
										Canal e anotação
									</Button>
								)}
							</div>
							{prospect.status !== "HANDED_OFF" && (
								<>
									<Divider />
									{!handingOff ? (
										<div className="flex gap-2">
											<Button variant="outlined" color="secondary" onClick={() => setHandingOff(true)}>
												Passar ao executivo
											</Button>
											{prospect.status !== "DISCARDED" && (
												<Button color="error" onClick={discard}>
													Descartar
												</Button>
											)}
										</div>
									) : (
										<>
											<Typography variant="subtitle2" className="font-bold">
												Passar ao executivo
											</Typography>
											<Typography variant="caption" color="text.secondary" component="p">
												Cria o negócio no pré-atendimento com a nota de passagem de bastão e avisa o executivo.
											</Typography>
											<div className="grid grid-cols-2 gap-2">
												<SimpleSelect
													label="Executivo"
													value={chosenExecutive}
													onChange={setExecutiveId}
													options={activeUsers(users?.data)}
												/>
												<SimpleSelect
													label="Serviço"
													value={chosenService}
													onChange={setServiceId}
													options={(services?.data.services ?? []).map((s) => ({ value: String(s.id), label: s.name }))}
												/>
											</div>
											<TextField
												label="Resumo para o executivo"
												value={handoffNote}
												onChange={(e) => setHandoffNote(e.target.value)}
												size="small"
												fullWidth
												multiline
												minRows={2}
											/>
											<div className="flex gap-2">
												<Button
													variant="contained"
													color="secondary"
													onClick={pass}
													disabled={handing || !chosenExecutive || !chosenService}
												>
													Passar o bastão
												</Button>
												<Button onClick={() => setHandingOff(false)}>Cancelar</Button>
											</div>
										</>
									)}
								</>
							)}
						</div>
						<div>
							<Typography variant="subtitle2" className="font-bold mb-1">
								Tentativas ({prospect.attempts.length})
							</Typography>
							{prospect.attempts.length === 0 && (
								<Typography variant="body2" color="text.secondary">
									Nenhuma tentativa ainda.
								</Typography>
							)}
							<div className="divide-y divide-gray-500/15 max-h-[60vh] overflow-auto">
								{prospect.attempts.map((a) => (
									<div key={a.id} className="py-2 text-sm">
										<div className="flex justify-between gap-2">
											<span className="font-semibold">
												{CHANNEL_LABELS[a.channel]} · {OUTCOME_LABELS[a.outcome]}
											</span>
											<span className="opacity-60 text-xs">{formatShortDate(a.createdAt)}</span>
										</div>
										{a.note && <div className="whitespace-pre-line">{a.note}</div>}
										<div className="opacity-60 text-xs">{a.user?.name}</div>
									</div>
								))}
							</div>
						</div>
					</div>
				)}
			</DialogContent>
		</Dialog>
	);
}

function NewProspectDialog({ onClose }: { onClose: () => void }) {
	const notify = useNotify();
	const { data: users } = useGetUsersQuery();
	const [create, { isLoading }] = useCreateProspectMutation();
	const [form, setForm] = useState({
		companyName: "",
		segment: "",
		contactName: "",
		contactPhone: "",
		contactEmail: "",
		category: "",
		notes: "",
		executiveId: null as string | null,
	});
	const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
		setForm({ ...form, [key]: e.target.value });
	const save = async () => {
		try {
			await create({ ...form, contactEmail: form.contactEmail || null }).unwrap();
			notify.success("Prospect criado");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose}>Novo prospect</DialogTitle>
			<DialogContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
				<TextField label="Empresa" value={form.companyName} onChange={set("companyName")} size="small" required />
				<TextField label="Segmento" value={form.segment} onChange={set("segment")} size="small" />
				<TextField label="Contato" value={form.contactName} onChange={set("contactName")} size="small" />
				<TextField label="Telefone" value={form.contactPhone} onChange={set("contactPhone")} size="small" />
				<TextField label="E-mail" value={form.contactEmail} onChange={set("contactEmail")} size="small" />
				<TextField label="Lista / categoria" value={form.category} onChange={set("category")} size="small" />
				<SimpleSelect
					label="Executivo que vai receber"
					value={form.executiveId}
					onChange={(v) => setForm({ ...form, executiveId: v })}
					options={activeUsers(users?.data)}
					emptyLabel="Definir depois"
				/>
				<TextField
					label="Observações"
					value={form.notes}
					onChange={set("notes")}
					size="small"
					multiline
					minRows={2}
					className="sm:col-span-2"
				/>
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose}>Cancelar</Button>
				<Button variant="contained" onClick={save} disabled={isLoading || !form.companyName.trim()}>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

function BulkDialog({ onClose }: { onClose: () => void }) {
	const notify = useNotify();
	const [lines, setLines] = useState("");
	const [category, setCategory] = useState("");
	const [bulk, { isLoading }] = useBulkProspectsMutation();
	const save = async () => {
		try {
			const res = await bulk({ lines, category: category || null }).unwrap();
			notify.success(`${res.data.created} prospect(s) criados, ${res.data.skipped} ignorados (já existiam ou vazios)`);
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose} subtitle="Uma empresa por linha: Empresa;Segmento;Contato;Telefone;E-mail">
				Colar lista de prospecção
			</DialogTitle>
			<DialogContent className="space-y-3">
				<TextField
					label="Lista (nome da lista ou da feira)"
					value={category}
					onChange={(e) => setCategory(e.target.value)}
					size="small"
					fullWidth
				/>
				<TextField
					value={lines}
					onChange={(e) => setLines(e.target.value)}
					multiline
					minRows={8}
					fullWidth
					placeholder={"Empresa X;Varejo;Maria;11999990000;maria@empresax.com\nEmpresa Y;Franquias"}
				/>
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose}>Cancelar</Button>
				<Button variant="contained" onClick={save} disabled={isLoading || !lines.trim()}>
					Importar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

/** Prospecção do SDR (M5): fila de empresas-alvo, tentativas de contato e passagem ao executivo. */
const QUEUE = "NEW,CONTACTING,QUALIFIED";

export function ProspectsPage() {
	const { user, isManager } = useAuth();
	const today = new Date().toISOString().slice(0, 10);
	const [tab, setTab] = useState<string>(QUEUE);
	const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
	const [search, setSearch] = useState("");
	const [category, setCategory] = useState<string | null>(null);
	const [ownerId, setOwnerId] = useState<string | null>(null);
	const [openId, setOpenId] = useState<number | null>(null);
	const [creating, setCreating] = useState(false);
	const [pasting, setPasting] = useState(false);
	const { data: users } = useGetUsersQuery(undefined, { skip: !isManager });
	const { data, isLoading } = useGetProspectsQuery({
		status: tab,
		search: search || undefined,
		category: category ?? undefined,
		ownerId: ownerId ?? undefined,
		mine: !isManager && !ownerId ? true : undefined,
	});
	// Fila única: quem tem tentativa vencida primeiro, depois quem nunca foi tentado, depois o resto por data.
	const prospects = [...(data?.data.prospects ?? [])].sort((a, b) => {
		if (tab !== QUEUE) return 0;
		const rank = (p: { nextAttemptAt: string | null }) =>
			!p.nextAttemptAt ? 1 : p.nextAttemptAt.slice(0, 10) <= today ? 0 : 2;
		return rank(a) - rank(b) || (a.nextAttemptAt ?? "").localeCompare(b.nextAttemptAt ?? "");
	});

	return (
		<>
			{openId && <ProspectDialog id={openId} onClose={() => setOpenId(null)} />}
			{creating && <NewProspectDialog onClose={() => setCreating(false)} />}
			{pasting && <BulkDialog onClose={() => setPasting(false)} />}
			<PageSimple
				header={
					<div className="space-y-3">
						<PageHeader>
							<PageTitle
								title="Prospecção"
								icon={<Telescope size={18} />}
								subInfo={`${prospects.length} empresa(s) · ${user?.name ?? ""}`}
							/>
							<div className="flex gap-2 items-center">
								<Button startIcon={<Plus size={16} />} onClick={() => setCreating(true)}>
									Novo prospect
								</Button>
								<IconButton aria-label="Mais ações" onClick={(e) => setMenuAnchor(e.currentTarget)}>
									<EllipsisVertical size={20} />
								</IconButton>
								<Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)}>
									<MenuItem
										onClick={() => {
											setMenuAnchor(null);
											setPasting(true);
										}}
									>
										<ListItemIcon>
											<ClipboardPaste size={16} />
										</ListItemIcon>
										Colar lista de empresas
									</MenuItem>
									<MenuItem component={Link} to="/eventos" onClick={() => setMenuAnchor(null)}>
										<ListItemIcon>
											<CalendarDays size={16} />
										</ListItemIcon>
										Feiras e eventos
									</MenuItem>
								</Menu>
							</div>
						</PageHeader>
						<Tabs value={tab} onChange={(_e, v) => setTab(v)} variant="scrollable">
							<Tab value={QUEUE} label="Fila" />
							<Tab value="HANDED_OFF" label={PROSPECT_STATUS_META.HANDED_OFF.label} />
							<Tab value="DISCARDED" label={PROSPECT_STATUS_META.DISCARDED.label} />
						</Tabs>
						<div className="flex flex-wrap gap-3">
							<TextField
								size="small"
								placeholder="Buscar empresa"
								value={search}
								onChange={(e) => setSearch(e.target.value)}
								slotProps={{
									input: {
										startAdornment: (
											<InputAdornment position="start">
												<Search size={16} />
											</InputAdornment>
										),
									},
								}}
							/>
							<SimpleSelect
								label="Lista"
								value={category}
								onChange={setCategory}
								options={(data?.data.categories ?? []).map((c) => ({ value: c, label: c }))}
								emptyLabel="Todas"
								className="w-52"
								fullWidth={false}
							/>
							{isManager && (
								<SimpleSelect
									label="SDR"
									value={ownerId}
									onChange={setOwnerId}
									options={activeUsers(users?.data)}
									emptyLabel="Todos"
									className="w-52"
									fullWidth={false}
								/>
							)}
						</div>
					</div>
				}
				content={
					isLoading ? (
						<LoadingContent />
					) : prospects.length === 0 ? (
						<EmptyState
							title="Nenhuma empresa nesta fila"
							description="Use “Colar lista” para subir uma lista de uma vez."
						/>
					) : (
						<div className="grid gap-2 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
							{prospects.map((p) => {
								const due = p.nextAttemptAt && p.nextAttemptAt.slice(0, 10) <= today;
								return (
									<Paper
										key={p.id}
										variant="outlined"
										className="p-3 cursor-pointer hover:shadow-md transition-shadow space-y-1"
										onClick={() => setOpenId(p.id)}
									>
										<div className="flex justify-between gap-2 items-start">
											<Typography variant="subtitle2" className="font-bold leading-tight">
												{p.company.name}
											</Typography>
											<ProspectStatusChip status={p.status} />
										</div>
										<Typography variant="caption" color="text.secondary" component="div">
											{[
												p.company.segment,
												p.company.contractsQty ? `${p.company.contractsQty} contratos` : null,
												p.category,
											]
												.filter(Boolean)
												.join(" · ") || "Sem dados"}
										</Typography>
										<Typography variant="body2">{p.contact?.name ?? "Sem contato"}</Typography>
										<div className="flex justify-between items-center text-xs opacity-80">
											<span>
												{p._count.attempts} tentativa(s)
												{p.lastAttemptAt ? ` · última ${timeAgo(p.lastAttemptAt)}` : ""}
											</span>
											{p.nextAttemptAt && (
												<span className={due ? "text-red-600 font-semibold" : ""}>
													próxima {formatShortDate(p.nextAttemptAt)}
												</span>
											)}
										</div>
										<div className="flex items-center gap-1 text-xs opacity-80">
											<UserAvatar user={p.owner} size={18} tooltip={false} />
											<span>{p.owner?.name ?? "Sem SDR"}</span>
											{p.executive && <span>→ {p.executive.name}</span>}
										</div>
									</Paper>
								);
							})}
						</div>
					)
				}
			/>
		</>
	);
}
