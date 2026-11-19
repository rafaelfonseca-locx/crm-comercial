import { useNotify } from "@/hooks/useNotify";
import type {
	CadenceStep,
	ObjectionPayload,
	ObjectionStage,
	PlaybookCadence,
	PlaybookObjection,
	PlaybookScript,
	ScriptItem,
} from "@/store/api/@types/playbook.types";
import {
	useSavePlaybookObjectionMutation,
	useUpdatePlaybookCadenceMutation,
	useUpdatePlaybookScriptMutation,
} from "@/store/api/hooks";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";

export const CHANNEL_LABELS = { WHATSAPP: "WhatsApp", CALL: "Ligação", EMAIL: "E-mail" } as const;
export const OBJECTION_STAGE_LABELS: Record<ObjectionStage, string> = {
	QUALIFICATION: "Pré-atendimento",
	MEETING: "Reunião",
	TRIAL: "Trial",
	CLOSING: "Venda",
};
export const VARIABLES_HINT = "Variáveis: {nome}, {empresa}, {vendedor} e {indicador}";

function useSubmit(onClose: () => void) {
	const notify = useNotify();
	return async (action: () => Promise<unknown>, message: string) => {
		try {
			await action();
			notify.success(message);
			onClose();
		} catch (error) {
			notify.apiError(error);
		}
	};
}

export function CadenceDialog({ cadence, onClose }: { cadence: PlaybookCadence; onClose: () => void }) {
	const submit = useSubmit(onClose);
	const [update, { isLoading }] = useUpdatePlaybookCadenceMutation();
	const [name, setName] = useState(cadence.name);
	const [description, setDescription] = useState(cadence.description ?? "");
	const [active, setActive] = useState(cadence.active);
	const [steps, setSteps] = useState<CadenceStep[]>(cadence.steps);
	const setStep = (index: number, patch: Partial<CadenceStep>) =>
		setSteps((list) => list.map((s, i) => (i === index ? { ...s, ...patch } : s)));
	const meeting = cadence.anchor === "meeting";

	return (
		<Dialog open onClose={onClose} fullWidth maxWidth="md">
			<DialogTitle>Editar cadência</DialogTitle>
			<DialogContent className="space-y-3">
				<div className="flex flex-col sm:flex-row gap-3 pt-2">
					<TextField label="Nome" value={name} onChange={(e) => setName(e.target.value)} fullWidth size="small" />
					<FormControlLabel
						control={<Switch checked={active} onChange={(e) => setActive(e.target.checked)} />}
						label="Ativa"
					/>
				</div>
				<TextField
					label="Quando usar"
					value={description}
					onChange={(e) => setDescription(e.target.value)}
					fullWidth
					multiline
					minRows={2}
					size="small"
				/>
				<Typography variant="caption" color="text.secondary" component="p">
					{meeting
						? "Dias contados da reunião: -1 = véspera, 0 = duas horas antes. O primeiro toque sai na hora em que a cadência começa."
						: "Dias contados do início da cadência (0 = no mesmo dia)."}{" "}
					{VARIABLES_HINT}.
				</Typography>
				{steps.map((step, index) => (
					<Paper
						// biome-ignore lint/suspicious/noArrayIndexKey: toques não têm id; a ordem é a identidade
						key={index}
						className="rounded-lg p-3 space-y-2"
						sx={{ border: 1, borderColor: "divider" }}
						elevation={0}
					>
						<div className="flex flex-wrap gap-2 items-center">
							<TextField
								label="Dia"
								type="number"
								size="small"
								value={step.day}
								onChange={(e) => setStep(index, { day: Number(e.target.value) })}
								className="w-24"
							/>
							<TextField
								select
								label="Canal"
								size="small"
								value={step.channel}
								onChange={(e) => setStep(index, { channel: e.target.value as CadenceStep["channel"] })}
								className="w-36"
							>
								{Object.entries(CHANNEL_LABELS).map(([value, label]) => (
									<MenuItem key={value} value={value}>
										{label}
									</MenuItem>
								))}
							</TextField>
							<TextField
								label="Toque"
								size="small"
								value={step.title}
								onChange={(e) => setStep(index, { title: e.target.value })}
								className="flex-1 min-w-48"
							/>
							<IconButton
								aria-label="Remover toque"
								onClick={() => setSteps((list) => list.filter((_, i) => i !== index))}
								disabled={steps.length === 1}
							>
								<Trash2 size={16} />
							</IconButton>
						</div>
						<TextField
							label="Mensagem ou orientação"
							size="small"
							value={step.message}
							onChange={(e) => setStep(index, { message: e.target.value })}
							fullWidth
							multiline
							minRows={3}
						/>
					</Paper>
				))}
				<Button
					startIcon={<Plus size={16} />}
					color="inherit"
					onClick={() =>
						setSteps((list) => [
							...list,
							{ day: (list[list.length - 1]?.day ?? 0) + 1, channel: "WHATSAPP", title: "", message: "" },
						])
					}
				>
					Adicionar toque
				</Button>
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose}>
					Cancelar
				</Button>
				<Button
					loading={isLoading}
					onClick={() =>
						submit(
							() => update({ id: cadence.id, name, description: description || null, active, steps }).unwrap(),
							"Cadência salva",
						)
					}
				>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

const newItemId = () => `i-${Math.random().toString(36).slice(2, 10)}`;

export function ScriptDialog({ script, onClose }: { script: PlaybookScript; onClose: () => void }) {
	const submit = useSubmit(onClose);
	const [update, { isLoading }] = useUpdatePlaybookScriptMutation();
	const [title, setTitle] = useState(script.title);
	const [items, setItems] = useState<ScriptItem[]>(script.items);
	const setItem = (id: string, patch: Partial<ScriptItem>) =>
		setItems((list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item)));

	return (
		<Dialog open onClose={onClose} fullWidth maxWidth="md">
			<DialogTitle>Editar roteiro</DialogTitle>
			<DialogContent className="space-y-3">
				<TextField
					label="Título"
					value={title}
					onChange={(e) => setTitle(e.target.value)}
					fullWidth
					size="small"
					className="mt-2"
				/>
				{items.map((item) => (
					<div key={item.id} className="flex gap-2 items-start">
						<div className="flex-1 space-y-2">
							<TextField
								label="Item"
								size="small"
								value={item.text}
								onChange={(e) => setItem(item.id, { text: e.target.value })}
								fullWidth
							/>
							<TextField
								label="Dica ou pergunta sugerida"
								size="small"
								value={item.hint ?? ""}
								onChange={(e) => setItem(item.id, { hint: e.target.value || null })}
								fullWidth
								multiline
							/>
						</div>
						<IconButton
							aria-label="Remover item"
							onClick={() => setItems((list) => list.filter((i) => i.id !== item.id))}
						>
							<Trash2 size={16} />
						</IconButton>
					</div>
				))}
				<Button
					startIcon={<Plus size={16} />}
					color="inherit"
					onClick={() => setItems((list) => [...list, { id: newItemId(), text: "", hint: null }])}
				>
					Adicionar item
				</Button>
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose}>
					Cancelar
				</Button>
				<Button
					loading={isLoading}
					onClick={() => submit(() => update({ id: script.id, title, items }).unwrap(), "Roteiro salvo")}
				>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

export function ObjectionDialog({ objection, onClose }: { objection: PlaybookObjection | null; onClose: () => void }) {
	const submit = useSubmit(onClose);
	const [save, { isLoading }] = useSavePlaybookObjectionMutation();
	const [form, setForm] = useState<ObjectionPayload>({
		stage: objection?.stage ?? null,
		title: objection?.title ?? "",
		customerSays: objection?.customerSays ?? "",
		response: objection?.response ?? "",
		feature: objection?.feature ?? "",
		active: objection?.active ?? true,
	});
	const set = (patch: Partial<ObjectionPayload>) => setForm((f) => ({ ...f, ...patch }));

	return (
		<Dialog open onClose={onClose} fullWidth maxWidth="sm">
			<DialogTitle>{objection ? "Editar objeção" : "Nova objeção"}</DialogTitle>
			<DialogContent className="space-y-3">
				<TextField
					select
					label="Etapa"
					size="small"
					fullWidth
					className="mt-2"
					value={form.stage ?? "ALL"}
					onChange={(e) => set({ stage: e.target.value === "ALL" ? null : (e.target.value as ObjectionStage) })}
				>
					<MenuItem value="ALL">Qualquer etapa</MenuItem>
					{Object.entries(OBJECTION_STAGE_LABELS).map(([value, label]) => (
						<MenuItem key={value} value={value}>
							{label}
						</MenuItem>
					))}
				</TextField>
				<TextField
					label="Objeção"
					size="small"
					fullWidth
					value={form.title}
					onChange={(e) => set({ title: e.target.value })}
				/>
				<TextField
					label="Como o cliente diz"
					size="small"
					fullWidth
					value={form.customerSays ?? ""}
					onChange={(e) => set({ customerSays: e.target.value })}
				/>
				<TextField
					label="Resposta sugerida"
					size="small"
					fullWidth
					multiline
					minRows={4}
					value={form.response}
					onChange={(e) => set({ response: e.target.value })}
					helperText={VARIABLES_HINT}
				/>
				<TextField
					label="Funcionalidade pedida (opcional)"
					size="small"
					fullWidth
					value={form.feature ?? ""}
					onChange={(e) => set({ feature: e.target.value })}
					helperText="Ao usar a resposta, entra em Funcionalidades pedidas do lead"
				/>
				<FormControlLabel
					control={<Switch checked={form.active ?? true} onChange={(e) => set({ active: e.target.checked })} />}
					label="Ativa"
				/>
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose}>
					Cancelar
				</Button>
				<Button
					loading={isLoading}
					onClick={() =>
						submit(
							() =>
								save({
									...form,
									id: objection?.id,
									customerSays: form.customerSays || null,
									feature: form.feature || null,
								}).unwrap(),
							"Objeção salva",
						)
					}
				>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}
