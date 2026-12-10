import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { SimpleSelect } from "@/features/deals/components";
import { STAGE_META, STAGE_ORDER } from "@/features/deals/constants";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { useGetServicesQuery } from "@/store/api/endpoints";
import { useDeletePlaybookItemMutation, useGetPlaybookQuery, useSavePlaybookItemMutation } from "@/store/api/salesApi";
import type { DealStage, PlaybookItem, PlaybookKind } from "@/store/api/types";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { BookOpen, Plus } from "lucide-react";
import { useState } from "react";

const KIND_LABELS: Record<PlaybookKind, string> = {
	SCRIPT: "Roteiro",
	OBJECTION: "Objeção e resposta",
	TIP: "Dica",
	CHECKLIST: "Checklist",
	MATERIAL: "Material de apoio",
};

type Form = Omit<PlaybookItem, "id" | "service" | "_count"> & { id?: number };
const EMPTY: Form = {
	kind: "TIP",
	title: "",
	body: "",
	serviceId: null,
	line: null,
	stage: null,
	url: null,
	sortOrder: 0,
	active: true,
};

function ItemDialog({ item, onClose }: { item: Form; onClose: () => void }) {
	const notify = useNotify();
	const [form, setForm] = useState<Form>(item);
	const { data: services } = useGetServicesQuery();
	const [save, { isLoading }] = useSavePlaybookItemMutation();
	const [remove] = useDeletePlaybookItemMutation();
	const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm({ ...form, [key]: value });
	const submit = async () => {
		try {
			await save(form).unwrap();
			notify.success("Playbook salvo");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose}>{form.id ? "Editar item" : "Novo item do playbook"}</DialogTitle>
			<DialogContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
				<SimpleSelect
					label="Tipo"
					value={form.kind}
					onChange={(v) => set("kind", (v ?? "TIP") as PlaybookKind)}
					options={Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label }))}
				/>
				<SimpleSelect
					label="Etapa"
					value={form.stage}
					onChange={(v) => set("stage", v as DealStage | null)}
					options={STAGE_ORDER.map((s) => ({ value: s, label: STAGE_META[s].label }))}
					emptyLabel="Todas"
				/>
				<SimpleSelect
					label="Linha"
					value={form.line}
					onChange={(v) => set("line", v)}
					options={(services?.data.lines ?? []).map((l) => ({ value: l, label: l }))}
					emptyLabel="Todas"
				/>
				<SimpleSelect
					label="Serviço"
					value={form.serviceId ? String(form.serviceId) : null}
					onChange={(v) => set("serviceId", v ? Number(v) : null)}
					options={(services?.data.services ?? []).map((s) => ({ value: String(s.id), label: s.name }))}
					emptyLabel="Todos"
				/>
				<TextField
					size="small"
					label="Título"
					value={form.title}
					onChange={(e) => set("title", e.target.value)}
					className="sm:col-span-2"
				/>
				{form.kind === "MATERIAL" && (
					<TextField
						size="small"
						label="Link do material (Drive, site, PDF)"
						placeholder="https://"
						value={form.url ?? ""}
						onChange={(e) => set("url", e.target.value)}
						className="sm:col-span-2"
					/>
				)}
				<TextField
					size="small"
					label={form.kind === "OBJECTION" ? "Como responder" : form.kind === "MATERIAL" ? "Quando usar" : "Conteúdo"}
					value={form.body}
					onChange={(e) => set("body", e.target.value)}
					multiline
					minRows={5}
					className="sm:col-span-2"
				/>
				<FormControlLabel
					control={<Checkbox checked={form.active} onChange={(e) => set("active", e.target.checked)} />}
					label="Ativo"
				/>
			</DialogContent>
			<DialogActions>
				{form.id && (
					<Button
						color="error"
						className="mr-auto"
						onClick={async () => {
							if (form.id && window.confirm("Excluir este item?")) {
								await remove(form.id);
								onClose();
							}
						}}
					>
						Excluir
					</Button>
				)}
				<Button onClick={onClose}>Cancelar</Button>
				<Button variant="contained" onClick={submit} disabled={isLoading || !form.title.trim() || !form.body.trim()}>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

/** Playbook (T33): roteiros, checklists, dicas, objeções e materiais de apoio por serviço/linha e etapa. */
export function PlaybookPage() {
	const { isManager } = useAuth();
	const [editing, setEditing] = useState<Form | null>(null);
	const [kind, setKind] = useState<string | null>(null);
	const { data, isLoading } = useGetPlaybookQuery({ all: isManager });
	const items = (data?.data ?? []).filter((i) => !kind || i.kind === kind);
	return (
		<>
			{editing && <ItemDialog item={editing} onClose={() => setEditing(null)} />}
			<PageSimple
				header={
					<PageHeader>
						<PageTitle
							title="Playbook"
							icon={<BookOpen size={18} />}
							subInfo="Aparece no card do negócio conforme o serviço e a etapa"
						/>
						<div className="flex gap-2 items-center flex-wrap">
							<SimpleSelect
								label="Tipo"
								value={kind}
								onChange={setKind}
								options={Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label }))}
								emptyLabel="Todos"
								className="w-48"
								fullWidth={false}
							/>
							{isManager && (
								<Button startIcon={<Plus size={16} />} onClick={() => setEditing(EMPTY)}>
									Novo item
								</Button>
							)}
						</div>
					</PageHeader>
				}
				content={
					isLoading ? (
						<LoadingContent />
					) : (
						<div className="grid gap-3 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
							{items.map((item) => (
								<Paper
									key={item.id}
									variant="outlined"
									className={`p-3 space-y-2 min-w-0 ${item.active ? "" : "opacity-60"}`}
								>
									<div className="flex justify-between items-start gap-2">
										<Typography variant="subtitle2" className="font-bold break-words min-w-0">
											{item.title}
										</Typography>
										<Chip size="small" label={KIND_LABELS[item.kind]} />
									</div>
									<Typography variant="caption" color="text.secondary" component="div">
										{[
											item.stage ? STAGE_META[item.stage].label : "Todas as etapas",
											item.service?.name ?? item.line ?? "Todos os serviços",
										].join(" · ")}
										{item._count?.objections ? ` · ouvida ${item._count.objections}x` : ""}
									</Typography>
									<Typography variant="body2" className="whitespace-pre-line break-words">
										{item.body}
									</Typography>
									{item.url && (
										<Button size="small" href={item.url} target="_blank" rel="noopener noreferrer">
											Abrir material
										</Button>
									)}
									{isManager && (
										<Button size="small" onClick={() => setEditing(item)}>
											Editar
										</Button>
									)}
								</Paper>
							))}
						</div>
					)
				}
			/>
		</>
	);
}
