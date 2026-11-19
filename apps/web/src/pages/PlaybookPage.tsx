import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageActions, PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { EmptyState } from "@/components/ui/EmptyState";
import { STAGE_META } from "@/features/leads/constants";
import {
	CHANNEL_LABELS,
	CadenceDialog,
	OBJECTION_STAGE_LABELS,
	ObjectionDialog,
	ScriptDialog,
} from "@/features/playbook/PlaybookDialogs";
import { useAskDialog } from "@/hooks/useAskDialog";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import type { PlaybookCadence, PlaybookObjection, PlaybookScript } from "@/store/api/@types/playbook.types";
import { useDeletePlaybookObjectionMutation, useGetPlaybookQuery } from "@/store/api/hooks";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import InputAdornment from "@mui/material/InputAdornment";
import Paper from "@mui/material/Paper";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { BookOpen, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";

type TabKey = "cadences" | "scripts" | "objections";

const normalize = (text: string) =>
	text
		.toLowerCase()
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "");
const matches = (query: string, ...texts: (string | null | undefined)[]) =>
	!query || texts.some((t) => t && normalize(t).includes(query));

function Card({ children }: { children: ReactNode }) {
	return (
		<Paper className="rounded-xl p-4 space-y-3" sx={{ border: 1, borderColor: "divider" }} elevation={0}>
			{children}
		</Paper>
	);
}

/** Playbook comercial: cadências por situação, roteiros por etapa e objeções. Só a gestão edita. */
export function PlaybookPage() {
	const { isManager } = useAuth();
	const { data, isLoading } = useGetPlaybookQuery();
	const [tab, setTab] = useState<TabKey>("cadences");
	const [search, setSearch] = useState("");
	const [editingCadence, setEditingCadence] = useState<PlaybookCadence | null>(null);
	const [editingScript, setEditingScript] = useState<PlaybookScript | null>(null);
	const [editingObjection, setEditingObjection] = useState<PlaybookObjection | "new" | null>(null);
	const query = normalize(search.trim());

	const filtered = useMemo(() => {
		const playbook = data?.data;
		if (!playbook) return null;
		return {
			cadences: playbook.cadences.filter(
				(c) => matches(query, c.name, c.description) || c.steps.some((s) => matches(query, s.title, s.message)),
			),
			scripts: playbook.scripts.filter(
				(s) => matches(query, s.title) || s.items.some((i) => matches(query, i.text, i.hint)),
			),
			objections: playbook.objections.filter((o) => matches(query, o.title, o.customerSays, o.response, o.feature)),
		};
	}, [data, query]);

	if (isLoading || !filtered) return <LoadingContent />;

	return (
		<PageSimple
			header={
				<PageHeader>
					<PageTitle
						title="Playbook"
						icon={<BookOpen size={18} strokeWidth={1.5} />}
						subInfo="Cadências, roteiros e objeções do RE Patrimonial"
					/>
					<PageActions>
						<TextField
							size="small"
							placeholder="Buscar no playbook"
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
						{isManager && tab === "objections" && (
							<Button startIcon={<Plus size={16} />} onClick={() => setEditingObjection("new")}>
								Nova objeção
							</Button>
						)}
					</PageActions>
				</PageHeader>
			}
			content={
				<div className="space-y-4">
					<Tabs value={tab} onChange={(_, v: TabKey) => setTab(v)} aria-label="Seções do playbook" variant="scrollable">
						<Tab value="cadences" label={`Cadências (${filtered.cadences.length})`} />
						<Tab value="scripts" label={`Roteiros (${filtered.scripts.length})`} />
						<Tab value="objections" label={`Objeções (${filtered.objections.length})`} />
					</Tabs>
					{tab === "cadences" && (
						<CadenceList cadences={filtered.cadences} canEdit={isManager} onEdit={setEditingCadence} />
					)}
					{tab === "scripts" && <ScriptList scripts={filtered.scripts} canEdit={isManager} onEdit={setEditingScript} />}
					{tab === "objections" && (
						<ObjectionList objections={filtered.objections} canEdit={isManager} onEdit={setEditingObjection} />
					)}
					{editingCadence && <CadenceDialog cadence={editingCadence} onClose={() => setEditingCadence(null)} />}
					{editingScript && <ScriptDialog script={editingScript} onClose={() => setEditingScript(null)} />}
					{editingObjection && (
						<ObjectionDialog
							objection={editingObjection === "new" ? null : editingObjection}
							onClose={() => setEditingObjection(null)}
						/>
					)}
				</div>
			}
		/>
	);
}

function EditButton({ onClick }: { onClick: () => void }) {
	return (
		<Button size="small" variant="outlined" color="inherit" startIcon={<Pencil size={14} />} onClick={onClick}>
			Editar
		</Button>
	);
}

function CadenceList({
	cadences,
	canEdit,
	onEdit,
}: { cadences: PlaybookCadence[]; canEdit: boolean; onEdit: (c: PlaybookCadence) => void }) {
	if (cadences.length === 0) return <EmptyState title="Nenhuma cadência encontrada" compact />;
	return (
		<div className="space-y-4">
			{cadences.map((cadence) => (
				<Card key={cadence.id}>
					<div className="flex flex-wrap items-start gap-2">
						<div className="flex-1 min-w-0">
							<Typography className="font-semibold">{cadence.name}</Typography>
							{cadence.description && (
								<Typography variant="body2" color="text.secondary">
									{cadence.description}
								</Typography>
							)}
						</div>
						{!cadence.active && <Chip size="small" label="Inativa" />}
						{canEdit && <EditButton onClick={() => onEdit(cadence)} />}
					</div>
					<div className="space-y-2">
						{cadence.steps.map((step, index) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: toques não têm id; a ordem é a identidade
							<div key={index} className="grid grid-cols-1 sm:grid-cols-[7rem_1fr] gap-1 sm:gap-3">
								<Typography variant="caption" color="text.secondary" className="font-medium pt-0.5">
									{cadence.anchor === "meeting"
										? index === 0
											? "Ao agendar"
											: step.day === 0
												? "Dia da reunião"
												: `${step.day} dia(s) da reunião`
										: `D${step.day}`}{" "}
									· {CHANNEL_LABELS[step.channel]}
								</Typography>
								<div>
									<Typography variant="body2" className="font-medium">
										{step.title}
									</Typography>
									<Typography variant="body2" color="text.secondary" className="whitespace-pre-wrap">
										{step.message}
									</Typography>
								</div>
							</div>
						))}
					</div>
				</Card>
			))}
		</div>
	);
}

function ScriptList({
	scripts,
	canEdit,
	onEdit,
}: { scripts: PlaybookScript[]; canEdit: boolean; onEdit: (s: PlaybookScript) => void }) {
	return (
		<div className="space-y-4">
			{scripts.map((script) => (
				<Card key={script.id}>
					<div className="flex items-start gap-2">
						<div className="flex-1 min-w-0">
							<Typography className="font-semibold">{script.title}</Typography>
							<Typography variant="caption" color="text.secondary">
								Etapa: {STAGE_META[script.stage].label}
								{script.stage === "QUALIFICATION" ? " (vale também para Novo lead)" : ""}
							</Typography>
						</div>
						{canEdit && <EditButton onClick={() => onEdit(script)} />}
					</div>
					<ol className="list-decimal pl-5 space-y-1">
						{script.items.map((item) => (
							<li key={item.id}>
								<Typography variant="body2">{item.text}</Typography>
								{item.hint && (
									<Typography variant="caption" color="text.secondary" component="p">
										{item.hint}
									</Typography>
								)}
							</li>
						))}
					</ol>
				</Card>
			))}
			<Card>
				<Typography className="font-semibold">Trial (5 a 7 dias)</Typography>
				<Typography variant="body2" color="text.secondary">
					O roteiro do trial é o checklist de cada trial, que aparece na aba Trial do lead e no painel Próximo passo.
				</Typography>
			</Card>
		</div>
	);
}

function ObjectionList({
	objections,
	canEdit,
	onEdit,
}: { objections: PlaybookObjection[]; canEdit: boolean; onEdit: (o: PlaybookObjection) => void }) {
	const { askBeforeDelete } = useAskDialog();
	const notify = useNotify();
	const [remove] = useDeletePlaybookObjectionMutation();
	if (objections.length === 0) return <EmptyState title="Nenhuma objeção encontrada" compact />;

	const handleDelete = (objection: PlaybookObjection) =>
		askBeforeDelete({
			title: "Excluir objeção?",
			subtitle: `"${objection.title}" sai do playbook. O histórico nos leads continua registrado.`,
			onRemove: async () => {
				try {
					await remove(objection.id).unwrap();
					notify.success("Objeção excluída");
				} catch (error) {
					notify.apiError(error);
				}
			},
		});

	return (
		<div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
			{objections.map((objection) => (
				<Card key={objection.id}>
					<div className="flex flex-wrap items-center gap-2">
						<Typography className="font-semibold flex-1 min-w-0">{objection.title}</Typography>
						<Chip
							size="small"
							variant="outlined"
							label={objection.stage ? OBJECTION_STAGE_LABELS[objection.stage] : "Qualquer etapa"}
						/>
						{!objection.active && <Chip size="small" label="Inativa" />}
					</div>
					{objection.customerSays && (
						<Typography variant="body2" color="text.secondary" className="italic">
							{objection.customerSays}
						</Typography>
					)}
					<Typography variant="body2" className="whitespace-pre-wrap">
						{objection.response}
					</Typography>
					<div className="flex flex-wrap items-center gap-2">
						<Typography variant="caption" color="text.secondary" className="flex-1">
							Registrada em leads: {objection.uses}
							{objection.feature ? ` · funcionalidade: ${objection.feature}` : ""}
						</Typography>
						{canEdit && <EditButton onClick={() => onEdit(objection)} />}
						{canEdit && (
							<Button
								size="small"
								color="error"
								startIcon={<Trash2 size={14} />}
								onClick={() => handleDelete(objection)}
							>
								Excluir
							</Button>
						)}
					</div>
				</Card>
			))}
		</div>
	);
}
