import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useNotify } from "@/hooks/useNotify";
import { useCreateCampaignMutation, useGetCampaignsQuery, useUpdateCampaignMutation } from "@/store/api/hooks";
import Button from "@mui/material/Button";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { type FormEvent, useState } from "react";

/** Lista de campanhas/ofertas mantida pela gestão. Encerrar tira a campanha das opções do formulário. */
export function CampaignsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
	const notify = useNotify();
	const { data } = useGetCampaignsQuery(undefined, { skip: !open });
	const [createCampaign, { isLoading: isCreating }] = useCreateCampaignMutation();
	const [updateCampaign] = useUpdateCampaignMutation();
	const [name, setName] = useState("");

	const handleCreate = async (event: FormEvent) => {
		event.preventDefault();
		if (!name.trim()) return;
		try {
			await createCampaign({ name: name.trim() }).unwrap();
			notify.success("Campanha cadastrada");
			setName("");
		} catch (error) {
			notify.apiError(error);
		}
	};

	const toggle = async (id: number, active: boolean) => {
		try {
			await updateCampaign({ id, active }).unwrap();
		} catch (error) {
			notify.apiError(error);
		}
	};

	const campaigns = data?.data ?? [];

	return (
		<Dialog open={open} onClose={onClose} maxWidth="xs" data-cy="campaigns-dialog">
			<DialogTitle onClose={onClose} subtitle="Escolhidas no lead; aparecem nos filtros e no Início.">
				Campanhas e ofertas
			</DialogTitle>
			<DialogContent>
				<form onSubmit={handleCreate} className="flex gap-2 items-start">
					<TextField
						size="small"
						label="Nova campanha"
						placeholder="Ex.: Black Friday 2026"
						value={name}
						onChange={(e) => setName(e.target.value)}
						slotProps={{ htmlInput: { maxLength: 60, "data-cy": "campaign-name" } }}
					/>
					<Button type="submit" loading={isCreating} disabled={!name.trim()} sx={{ height: 40 }}>
						Adicionar
					</Button>
				</form>
				{campaigns.length === 0 ? (
					<Typography variant="body2" color="text.secondary" className="pt-4">
						Nenhuma campanha cadastrada.
					</Typography>
				) : (
					<List dense className="pt-2">
						{campaigns.map((c) => (
							<ListItem
								key={c.id}
								disableGutters
								secondaryAction={
									<Tooltip title={c.active ? "Ativa: aparece no formulário do lead" : "Encerrada"}>
										<Switch
											edge="end"
											checked={c.active}
											onChange={(_, checked) => toggle(c.id, checked)}
											slotProps={{ input: { "aria-label": `Campanha ${c.name} ativa` } }}
										/>
									</Tooltip>
								}
							>
								<ListItemText
									primary={c.name}
									secondary={`${c.leads} lead${c.leads === 1 ? "" : "s"}${c.active ? "" : " · encerrada"}`}
								/>
							</ListItem>
						))}
					</List>
				)}
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose}>
					Fechar
				</Button>
			</DialogActions>
		</Dialog>
	);
}
