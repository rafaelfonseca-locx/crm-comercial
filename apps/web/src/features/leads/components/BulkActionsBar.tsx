import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useAskDialog } from "@/hooks/useAskDialog";
import { useNotify } from "@/hooks/useNotify";
import type { BulkLeadAction } from "@/store/api/@types/lead.types";
import { useBulkLeadActionMutation, useGetUsersQuery } from "@/store/api/hooks";
import Button from "@mui/material/Button";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Repeat, Tag, UserRoundCog, X } from "lucide-react";
import { useState } from "react";

const plural = (n: number) => (n === 1 ? "1 lead" : `${n} leads`);

/** Ações em lote para os leads selecionados na lista. */
export function BulkActionsBar({ ids, onDone }: { ids: number[]; onDone: () => void }) {
	const notify = useNotify();
	const { ask } = useAskDialog();
	const { data: users } = useGetUsersQuery();
	const [bulkAction, { isLoading }] = useBulkLeadActionMutation();
	const [ownerAnchor, setOwnerAnchor] = useState<HTMLElement | null>(null);
	const [tagOpen, setTagOpen] = useState(false);
	const [tag, setTag] = useState("");

	if (ids.length === 0) return null;

	const run = async (action: BulkLeadAction, done: (updated: number) => string) => {
		try {
			const { data } = await bulkAction(action).unwrap();
			const skipped = data.skipped > 0 ? ` (${plural(data.skipped)} sem alteração)` : "";
			notify.success(`${done(data.updated)}${skipped}`);
			onDone();
		} catch (error) {
			notify.apiError(error);
		}
	};

	const handleTransfer = (ownerId: string, name: string) => {
		setOwnerAnchor(null);
		ask({
			title: "Transferir responsável",
			subtitle: `${plural(ids.length)} passarão para ${name}. As tarefas pendentes da cadência vão junto.`,
			confirmText: "Transferir",
			onConfirm: () => run({ action: "transfer", ids, ownerId }, (n) => `${plural(n)} transferido(s) para ${name}`),
		});
	};

	const handleTag = async () => {
		const value = tag.trim();
		if (!value) return;
		await run({ action: "addTag", ids, tag: value }, (n) => `Tag "${value}" adicionada a ${plural(n)}`);
		setTagOpen(false);
		setTag("");
	};

	const handleCadence = () =>
		ask({
			title: "Iniciar cadência",
			subtitle: `Cria as tarefas D0, D2, D5 e D10 para o responsável de cada um dos ${plural(ids.length)}. Leads fechados, parceiros ou já em cadência são pulados.`,
			confirmText: "Iniciar cadência",
			onConfirm: () => run({ action: "startCadence", ids }, (n) => `Cadência iniciada em ${plural(n)}`),
		});

	return (
		<Paper
			variant="outlined"
			className="flex flex-wrap items-center gap-2 px-3 py-2"
			sx={{ borderRadius: 3, bgcolor: "action.hover" }}
			data-cy="leads-bulk-bar"
		>
			<Typography variant="body2" fontWeight={600} className="mr-2">
				{ids.length === 1 ? "1 selecionado" : `${ids.length} selecionados`}
			</Typography>
			<Button
				size="small"
				variant="outlined"
				color="inherit"
				startIcon={<UserRoundCog size={16} strokeWidth={1.5} />}
				onClick={(e) => setOwnerAnchor(e.currentTarget)}
				disabled={isLoading}
				data-cy="bulk-transfer"
			>
				Transferir responsável
			</Button>
			<Menu anchorEl={ownerAnchor} open={!!ownerAnchor} onClose={() => setOwnerAnchor(null)}>
				{(users?.data ?? [])
					.filter((u) => u.active)
					.map((u) => (
						<MenuItem key={u.id} dense onClick={() => handleTransfer(u.id, u.name)}>
							{u.name}
						</MenuItem>
					))}
			</Menu>
			<Button
				size="small"
				variant="outlined"
				color="inherit"
				startIcon={<Tag size={16} strokeWidth={1.5} />}
				onClick={() => setTagOpen(true)}
				disabled={isLoading}
				data-cy="bulk-tag"
			>
				Adicionar tag
			</Button>
			<Button
				size="small"
				variant="outlined"
				color="inherit"
				startIcon={<Repeat size={16} strokeWidth={1.5} />}
				onClick={handleCadence}
				disabled={isLoading}
				data-cy="bulk-cadence"
			>
				Iniciar cadência
			</Button>
			<Button size="small" color="inherit" startIcon={<X size={16} strokeWidth={1.5} />} onClick={onDone}>
				Limpar seleção
			</Button>

			<Dialog open={tagOpen} onClose={isLoading ? undefined : () => setTagOpen(false)} maxWidth="xs">
				<DialogTitle onClose={() => setTagOpen(false)} subtitle={plural(ids.length)}>
					Adicionar tag
				</DialogTitle>
				<DialogContent>
					<TextField
						autoFocus
						label="Tag"
						value={tag}
						onChange={(e) => setTag(e.target.value)}
						onKeyDown={(e) => e.key === "Enter" && handleTag()}
						slotProps={{ htmlInput: { maxLength: 30 } }}
					/>
				</DialogContent>
				<DialogActions>
					<Button variant="outlined" color="inherit" onClick={() => setTagOpen(false)} disabled={isLoading}>
						Cancelar
					</Button>
					<Button onClick={handleTag} loading={isLoading} disabled={!tag.trim()}>
						Adicionar
					</Button>
				</DialogActions>
			</Dialog>
		</Paper>
	);
}
