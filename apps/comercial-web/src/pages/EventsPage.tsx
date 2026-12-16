import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { useDeleteEventMutation, useGetEventsQuery, useSaveEventMutation } from "@/store/api/salesApi";
import type { EventInput, EventItem } from "@/store/api/types";
import { formatCompactCurrency, formatCurrency, formatPercent, formatShortDate } from "@/utils/formatters";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { CalendarDays, ChevronLeft, ChevronRight, ExternalLink, Plus } from "lucide-react";
import { useState } from "react";

const EMPTY: EventInput = {
	name: "",
	attending: false,
	ticketCost: 0,
	travelCost: 0,
	hotelCost: 0,
	otherCost: 0,
};

function EventDialog({ event, onClose }: { event: EventItem | null; onClose: () => void }) {
	const notify = useNotify();
	const [form, setForm] = useState<EventInput>(event ?? EMPTY);
	const [save, { isLoading }] = useSaveEventMutation();
	const [remove] = useDeleteEventMutation();
	const set = <K extends keyof EventInput>(key: K, value: EventInput[K]) => setForm({ ...form, [key]: value });
	const text = (key: keyof EventInput, label: string, className?: string) => (
		<TextField
			size="small"
			label={label}
			value={(form[key] as string | null | undefined) ?? ""}
			onChange={(e) => set(key, e.target.value as never)}
			className={className}
		/>
	);
	const money = (key: "ticketCost" | "travelCost" | "hotelCost" | "otherCost", label: string) => (
		<TextField
			size="small"
			type="number"
			label={label}
			value={form[key]}
			onChange={(e) => set(key, Number(e.target.value || 0))}
		/>
	);
	const submit = async () => {
		try {
			await save({ ...form, id: event?.id }).unwrap();
			notify.success("Evento salvo");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	const del = async () => {
		if (!event || !window.confirm("Excluir este evento? Os negócios ligados a ele ficam sem evento.")) return;
		await remove(event.id);
		onClose();
	};
	return (
		<Dialog open onClose={onClose} maxWidth="md">
			<DialogTitle onClose={onClose}>{event ? "Editar evento" : "Novo evento"}</DialogTitle>
			<DialogContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
				{text("name", "Nome", "sm:col-span-2 lg:col-span-4")}
				<TextField
					size="small"
					type="date"
					label="Início"
					value={form.startsAt?.slice(0, 10) ?? ""}
					onChange={(e) => set("startsAt", e.target.value || null)}
					slotProps={{ inputLabel: { shrink: true } }}
				/>
				<TextField
					size="small"
					type="date"
					label="Fim"
					value={form.endsAt?.slice(0, 10) ?? ""}
					onChange={(e) => set("endsAt", e.target.value || null)}
					slotProps={{ inputLabel: { shrink: true } }}
				/>
				{text("city", "Cidade")}
				{text("state", "UF")}
				{text("kind", "Tipo")}
				{text("segment", "Segmento")}
				{text("site", "Site", "sm:col-span-2")}
				{text("ticketInfo", "Ingresso")}
				{text("schedule", "Horário")}
				{text("team", "Equipe", "sm:col-span-2")}
				{money("ticketCost", "Ingresso/estande (R$)")}
				{money("travelCost", "Passagem (R$)")}
				{money("hotelCost", "Hotel (R$)")}
				{money("otherCost", "Outros (R$)")}
				<FormControlLabel
					className="sm:col-span-2"
					control={<Checkbox checked={form.attending} onChange={(e) => set("attending", e.target.checked)} />}
					label="A LocX vai participar"
				/>
				<TextField
					size="small"
					label="Observações"
					value={form.notes ?? ""}
					onChange={(e) => set("notes", e.target.value)}
					multiline
					minRows={2}
					className="sm:col-span-2 lg:col-span-4"
				/>
			</DialogContent>
			<DialogActions>
				{event && (
					<Button color="error" onClick={del} className="mr-auto">
						Excluir
					</Button>
				)}
				<Button onClick={onClose}>Cancelar</Button>
				<Button variant="contained" onClick={submit} disabled={isLoading || !form.name.trim()}>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

/** Feiras e eventos (T31): agenda do ano, custos, leads gerados e retorno. */
export function EventsPage() {
	const { isManager } = useAuth();
	const [year, setYear] = useState(new Date().getFullYear());
	const [editing, setEditing] = useState<EventItem | null | "new">(null);
	const { data, isLoading } = useGetEventsQuery({ year });
	const events = data?.data ?? [];
	const totals = events.reduce(
		(acc, e) => ({ cost: acc.cost + e.cost, leads: acc.leads + e.leads, won: acc.won + e.wonAmount }),
		{ cost: 0, leads: 0, won: 0 },
	);
	const today = new Date().toISOString().slice(0, 10);
	return (
		<>
			{editing && <EventDialog event={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
			<PageSimple
				header={
					<PageHeader>
						<PageTitle
							title="Feiras e eventos"
							icon={<CalendarDays size={18} />}
							subInfo={`${events.length} evento(s) · custo ${formatCurrency(totals.cost)} · ${totals.leads} lead(s) · ganho ${formatCompactCurrency(totals.won)}`}
						/>
						<div className="flex items-center gap-1">
							<IconButton aria-label="Ano anterior" onClick={() => setYear(year - 1)} size="small">
								<ChevronLeft size={18} />
							</IconButton>
							<Typography className="font-bold">{year}</Typography>
							<IconButton aria-label="Próximo ano" onClick={() => setYear(year + 1)} size="small">
								<ChevronRight size={18} />
							</IconButton>
							{isManager && (
								<Button startIcon={<Plus size={16} />} onClick={() => setEditing("new")} className="ml-2">
									Novo evento
								</Button>
							)}
						</div>
					</PageHeader>
				}
				content={
					isLoading ? (
						<LoadingContent />
					) : events.length === 0 ? (
						<EmptyState
							title={`Nenhum evento em ${year}`}
							action={
								<Button startIcon={<Plus size={16} />} onClick={() => setEditing("new")}>
									Novo evento
								</Button>
							}
						/>
					) : (
						<div className="grid gap-3 grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
							{events.map((e) => {
								const past = e.startsAt && e.startsAt.slice(0, 10) < today;
								return (
									<Paper key={e.id} variant="outlined" className={`p-3 space-y-1 min-w-0 ${past ? "opacity-75" : ""}`}>
										<div className="flex justify-between gap-2 items-start">
											<Typography variant="subtitle2" className="font-bold leading-tight break-words min-w-0">
												{e.name}
											</Typography>
											{e.attending && <Chip size="small" color="primary" label="Vamos" />}
										</div>
										<Typography variant="caption" color="text.secondary" component="div" className="break-words">
											{[
												e.startsAt ? formatShortDate(e.startsAt) : "Sem data",
												[e.city, e.state].filter(Boolean).join("/"),
												e.segment,
											]
												.filter(Boolean)
												.join(" · ")}
										</Typography>
										<div className="grid grid-cols-2 sm:grid-cols-4 gap-1 text-xs pt-1">
											<div>
												<div className="opacity-60">Custo</div>
												<b>{formatCompactCurrency(e.cost)}</b>
											</div>
											<div>
												<div className="opacity-60">Leads</div>
												<b>{e.leads}</b>
											</div>
											<div>
												<div className="opacity-60">Ganhos</div>
												<b>{e.won}</b>
											</div>
											<div>
												<div className="opacity-60">Retorno</div>
												<b>{e.roi === null ? "-" : formatPercent(e.roi)}</b>
											</div>
										</div>
										<div className="flex gap-1 pt-1">
											{e.site && (
												<Button
													size="small"
													href={e.site}
													target="_blank"
													rel="noreferrer"
													endIcon={<ExternalLink size={12} />}
												>
													Site
												</Button>
											)}
											{isManager && (
												<Button size="small" onClick={() => setEditing(e)}>
													Editar
												</Button>
											)}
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
