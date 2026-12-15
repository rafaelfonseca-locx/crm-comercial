import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useAskDialog } from "@/hooks/useAskDialog";
import { useNotify } from "@/hooks/useNotify";
import {
	downloadProposal,
	useDeleteProposalMutation,
	useUpdateProposalMutation,
	useUploadProposalMutation,
} from "@/store/api/endpoints";
import type { DealDetail, Proposal } from "@/store/api/types";
import { useAppSelector } from "@/store/hooks";
import { formatCurrency, formatShortDate } from "@/utils/formatters";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { differenceInCalendarDays } from "date-fns";
import { Download, FileUp, MoreVertical } from "lucide-react";
import { useRef, useState } from "react";
import { toNumber } from "./components";
import { PROPOSAL_STATUS_META } from "./constants";

const ACCEPT = ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx";

function ConditionsDialog({ proposal, onClose }: { proposal: Proposal | null; onClose: () => void }) {
	const notify = useNotify();
	const [update, { isLoading }] = useUpdateProposalMutation();
	const [amount, setAmount] = useState(String(toNumber(proposal?.amount)));
	const [installments, setInstallments] = useState(String(proposal?.installments ?? 3));
	const [conditions, setConditions] = useState(proposal?.conditions ?? "");
	if (!proposal) return null;
	const handleSave = async () => {
		try {
			await update({
				id: proposal.id,
				dealId: proposal.dealId,
				amount: amount === "" ? null : Number(amount),
				installments: Number(installments) || 1,
				conditions: conditions || null,
			}).unwrap();
			notify.success("Condições salvas");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="xs">
			<DialogTitle
				onClose={onClose}
				subtitle="Padrão: parcelamento em 3 a 4 meses; aceite por e-mail; pagamento por nota fiscal."
			>
				Condições da proposta v{proposal.version}
			</DialogTitle>
			<DialogContent className="space-y-3">
				<TextField
					size="small"
					fullWidth
					type="number"
					label="Valor proposto (R$)"
					value={amount}
					onChange={(e) => setAmount(e.target.value)}
				/>
				<TextField
					size="small"
					fullWidth
					type="number"
					label="Parcelas"
					value={installments}
					onChange={(e) => setInstallments(e.target.value)}
				/>
				<TextField
					size="small"
					fullWidth
					multiline
					minRows={3}
					label="Condições negociadas"
					value={conditions}
					onChange={(e) => setConditions(e.target.value)}
				/>
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose}>
					Cancelar
				</Button>
				<Button onClick={handleSave} loading={isLoading}>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

/** Propostas do negócio (M7): cada arquivo é uma versão; ao marcar como enviada, a validade de 30 dias e o FUP entram sozinhos. */
export function ProposalsCard({ deal }: { deal: DealDetail }) {
	const notify = useNotify();
	const token = useAppSelector((s) => s.auth.token);
	const { askBeforeDelete } = useAskDialog();
	const inputRef = useRef<HTMLInputElement>(null);
	const [upload, { isLoading: uploading }] = useUploadProposalMutation();
	const [update] = useUpdateProposalMutation();
	const [remove] = useDeleteProposalMutation();
	const [menu, setMenu] = useState<{ anchor: HTMLElement; proposal: Proposal } | null>(null);
	const [editing, setEditing] = useState<Proposal | null>(null);

	const handleFile = async (file: File | undefined) => {
		if (!file) return;
		if (file.size > 10 * 1024 * 1024) return notify.apiError(null, "O arquivo passa de 10 MB");
		try {
			const result = await upload({ dealId: deal.id, file }).unwrap();
			notify.success(`Proposta v${result.data.version} anexada. Marque como enviada quando mandar ao cliente`);
		} catch (err) {
			notify.apiError(err);
		} finally {
			if (inputRef.current) inputRef.current.value = "";
		}
	};

	const setStatus = async (proposal: Proposal, status: Proposal["status"]) => {
		setMenu(null);
		try {
			await update({ id: proposal.id, dealId: deal.id, status }).unwrap();
			notify.success(
				status === "SENT" ? "Proposta enviada: retorno agendado e validade de 30 dias contando" : "Proposta atualizada",
			);
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<Paper variant="outlined" className="p-4 space-y-3">
			<div className="flex items-center justify-between">
				<Typography variant="subtitle2" className="font-bold">
					Propostas
				</Typography>
				<Button
					size="small"
					variant="outlined"
					startIcon={<FileUp size={14} />}
					onClick={() => inputRef.current?.click()}
					loading={uploading}
				>
					Anexar versão
				</Button>
				<input
					ref={inputRef}
					type="file"
					accept={ACCEPT}
					hidden
					onChange={(e) => handleFile(e.target.files?.[0])}
					data-cy="proposal-file"
				/>
			</div>
			{deal.proposals.length === 0 ? (
				<Typography variant="body2" color="text.secondary">
					Nenhuma proposta anexada. O arquivo é obrigatório para ir para Contrato.
				</Typography>
			) : (
				<ul className="space-y-2">
					{deal.proposals.map((p) => {
						const expiresIn = p.validUntil ? differenceInCalendarDays(new Date(p.validUntil), new Date()) : null;
						const expiring = p.status === "SENT" && expiresIn !== null && expiresIn <= 5;
						return (
							<li key={p.id} className="flex items-start gap-2 border rounded-lg p-2">
								<div className="min-w-0 flex-1">
									<div className="flex items-center gap-2 flex-wrap">
										<Typography variant="body2" className="font-semibold">
											v{p.version}
										</Typography>
										<Chip size="small" {...PROPOSAL_STATUS_META[p.status]} />
										{expiring && (
											<Chip
												size="small"
												color={expiresIn < 0 ? "error" : "warning"}
												label={expiresIn < 0 ? "Vencida" : `Vence em ${expiresIn}d`}
											/>
										)}
									</div>
									<Typography variant="caption" color="text.secondary" component="div" className="truncate">
										{p.fileName}
									</Typography>
									<Typography variant="caption" color="text.secondary" component="div">
										{formatCurrency(toNumber(p.amount))} em {p.installments}x
										{p.sentAt ? ` · enviada ${formatShortDate(p.sentAt)}` : ""}
										{p.validUntil ? ` · válida até ${formatShortDate(p.validUntil)}` : ""}
									</Typography>
									{p.conditions && (
										<Typography variant="caption" component="div" className="whitespace-pre-wrap">
											{p.conditions}
										</Typography>
									)}
								</div>
								<IconButton
									size="small"
									aria-label="Baixar"
									onClick={() => downloadProposal(p, token).catch(notify.apiError)}
								>
									<Download size={15} />
								</IconButton>
								<IconButton
									size="small"
									aria-label="Mais ações"
									onClick={(e) => setMenu({ anchor: e.currentTarget, proposal: p })}
								>
									<MoreVertical size={15} />
								</IconButton>
							</li>
						);
					})}
				</ul>
			)}
			<Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)}>
				{menu?.proposal.status !== "SENT" && (
					<MenuItem onClick={() => menu && setStatus(menu.proposal, "SENT")}>Marcar como enviada</MenuItem>
				)}
				{menu?.proposal.status === "SENT" && (
					<MenuItem onClick={() => menu && setStatus(menu.proposal, "ACCEPTED")}>Marcar como aceita</MenuItem>
				)}
				{menu?.proposal.status === "SENT" && (
					<MenuItem onClick={() => menu && setStatus(menu.proposal, "REJECTED")}>Marcar como recusada</MenuItem>
				)}
				<MenuItem
					onClick={() => {
						setEditing(menu?.proposal ?? null);
						setMenu(null);
					}}
				>
					Valor, parcelas e condições
				</MenuItem>
				{menu?.proposal.status === "DRAFT" && (
					<MenuItem
						sx={{ color: "error.main" }}
						onClick={() => {
							const proposal = menu.proposal;
							setMenu(null);
							askBeforeDelete({
								title: `Excluir a proposta v${proposal.version}?`,
								subtitle: proposal.fileName,
								onRemove: async () => {
									await remove({ id: proposal.id, dealId: deal.id }).unwrap();
								},
							});
						}}
					>
						Excluir
					</MenuItem>
				)}
			</Menu>
			{editing && <ConditionsDialog key={editing.id} proposal={editing} onClose={() => setEditing(null)} />}
		</Paper>
	);
}
