import { RHFDateField, RHFTextField } from "@/components/form/fields";
import { GridForm } from "@/components/layout/Form";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useAskDialog } from "@/hooks/useAskDialog";
import { useNotify } from "@/hooks/useNotify";
import type { BulkLeadAction } from "@/store/api/@types/lead.types";
import { useBulkLeadActionMutation, useGetCampaignsQuery, useGetUsersQuery } from "@/store/api/hooks";
import { zodResolver } from "@hookform/resolvers/zod";
import Button from "@mui/material/Button";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Megaphone, Repeat, Sprout, Tag, UserRoundCog, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod/v3";

const plural = (n: number) => (n === 1 ? "1 lead" : `${n} leads`);

const nurtureSchema = z.object({
	resumeAt: z
		.string({ required_error: "Informe quando retomar", invalid_type_error: "Informe quando retomar" })
		.min(1, "Informe quando retomar"),
	note: z.string().trim().max(2000).nullish(),
});
type NurtureSchema = z.infer<typeof nurtureSchema>;

/** Ações em lote para os leads selecionados na lista. */
export function BulkActionsBar({ ids, onDone }: { ids: number[]; onDone: () => void }) {
	const notify = useNotify();
	const { ask } = useAskDialog();
	const { data: users } = useGetUsersQuery();
	const { data: campaigns } = useGetCampaignsQuery();
	const [bulkAction, { isLoading }] = useBulkLeadActionMutation();
	const [ownerAnchor, setOwnerAnchor] = useState<HTMLElement | null>(null);
	const [tagOpen, setTagOpen] = useState(false);
	const [tag, setTag] = useState("");
	const [campaignAnchor, setCampaignAnchor] = useState<HTMLElement | null>(null);
	const [nurtureOpen, setNurtureOpen] = useState(false);
	const {
		control,
		handleSubmit,
		reset,
		formState: { errors },
	} = useForm<NurtureSchema>({ resolver: zodResolver(nurtureSchema) });

	useEffect(() => {
		if (!nurtureOpen) return;
		const inAMonth = new Date();
		inAMonth.setDate(inAMonth.getDate() + 30);
		inAMonth.setHours(9, 0, 0, 0);
		reset({ resumeAt: inAMonth.toISOString(), note: null });
	}, [nurtureOpen, reset]);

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

	const handleCampaign = (campaignId: number | null, name: string | null) => {
		setCampaignAnchor(null);
		run({ action: "setCampaign", ids, campaignId }, (n) =>
			name ? `Campanha "${name}" definida em ${plural(n)}` : `Campanha removida de ${plural(n)}`,
		);
	};

	const handleNurture = async (values: NurtureSchema) => {
		await run({ action: "nurture", ids, ...values }, (n) => `${plural(n)} movido(s) para nutrição`);
		setNurtureOpen(false);
	};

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
			<Button
				size="small"
				variant="outlined"
				color="inherit"
				startIcon={<Megaphone size={16} strokeWidth={1.5} />}
				onClick={(e) => setCampaignAnchor(e.currentTarget)}
				disabled={isLoading}
				data-cy="bulk-campaign"
			>
				Definir campanha
			</Button>
			<Menu anchorEl={campaignAnchor} open={!!campaignAnchor} onClose={() => setCampaignAnchor(null)}>
				{(campaigns?.data ?? [])
					.filter((c) => c.active)
					.map((c) => (
						<MenuItem key={c.id} dense onClick={() => handleCampaign(c.id, c.name)}>
							{c.name}
						</MenuItem>
					))}
				<MenuItem dense onClick={() => handleCampaign(null, null)}>
					Sem campanha
				</MenuItem>
			</Menu>
			<Button
				size="small"
				variant="outlined"
				color="inherit"
				startIcon={<Sprout size={16} strokeWidth={1.5} />}
				onClick={() => setNurtureOpen(true)}
				disabled={isLoading}
				data-cy="bulk-nurture"
			>
				Mover para nutrição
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

			<Dialog open={nurtureOpen} onClose={isLoading ? undefined : () => setNurtureOpen(false)} maxWidth="xs">
				<DialogTitle onClose={() => setNurtureOpen(false)} subtitle={plural(ids.length)}>
					Mover para nutrição
				</DialogTitle>
				<DialogContent>
					<form id="bulk-nurture-form" onSubmit={handleSubmit(handleNurture)} noValidate>
						<GridForm>
							<RHFDateField
								className="col-span-12"
								control={control}
								name="resumeAt"
								label="Retomar em*"
								disablePast
								disabled={isLoading}
								error={!!errors.resumeAt}
								helperText={
									errors.resumeAt?.message ??
									"Saem do pipeline ativo, não contam como perda e cada um ganha uma tarefa de retomada. Leads ganhos ou já em nutrição são pulados."
								}
							/>
							<RHFTextField
								className="col-span-12"
								control={control}
								name="note"
								label="Observação"
								multiline
								minRows={2}
								disabled={isLoading}
							/>
						</GridForm>
					</form>
				</DialogContent>
				<DialogActions>
					<Button variant="outlined" color="inherit" onClick={() => setNurtureOpen(false)} disabled={isLoading}>
						Cancelar
					</Button>
					<Button type="submit" form="bulk-nurture-form" loading={isLoading}>
						Mover para nutrição
					</Button>
				</DialogActions>
			</Dialog>
		</Paper>
	);
}
