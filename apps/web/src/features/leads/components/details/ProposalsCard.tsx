import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { describeQuote, planOptions, useTerms } from "@/features/terms/terms";
import { useNotify } from "@/hooks/useNotify";
import type { BillingCycle, Lead, Proposal, ProposalStatus } from "@/store/api/@types/lead.types";
import { useDeleteProposalMutation, useGetProposalsQuery, useSaveProposalMutation } from "@/store/api/hooks";
import { formatCurrency, formatShortDate } from "@/utils/formatters";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { EllipsisVertical, FileText, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { BILLING_CYCLE_LABELS } from "../../constants";
import { useLeadDialogs } from "../dialogs/LeadDialogsProvider";
import { InfoCard } from "./InfoCards";

const STATUS_META: Record<ProposalStatus, { label: string; color: "default" | "info" | "success" | "error" }> = {
	DRAFT: { label: "Rascunho", color: "default" },
	SENT: { label: "Enviada", color: "info" },
	ACCEPTED: { label: "Aceita", color: "success" },
	REJECTED: { label: "Recusada", color: "error" },
};

/** Próximas situações possíveis a partir da atual (espelha a regra da API). */
const ACTIONS: Record<ProposalStatus, { to: ProposalStatus; label: string }[]> = {
	DRAFT: [{ to: "SENT", label: "Marcar como enviada" }],
	SENT: [
		{ to: "ACCEPTED", label: "Cliente aceitou" },
		{ to: "REJECTED", label: "Cliente recusou" },
		{ to: "DRAFT", label: "Voltar para rascunho" },
	],
	ACCEPTED: [{ to: "SENT", label: "Voltar para enviada" }],
	REJECTED: [{ to: "SENT", label: "Reenviar" }],
};

/** Propostas do lead: plano, ciclo e valor de cada uma, com a situação. A enviada atualiza a oportunidade. */
export function ProposalsCard({ lead }: { lead: Lead }) {
	const { data } = useGetProposalsQuery(lead.id);
	const [dialog, setDialog] = useState<Proposal | "new" | null>(null);
	const proposals = data?.data ?? [];
	const canCreate = lead.status === "OPEN";

	return (
		<InfoCard
			title="Propostas"
			info="Registre cada proposta enviada. A proposta enviada atualiza plano, ciclo e valor da oportunidade."
			action={
				canCreate ? (
					<Button size="small" startIcon={<Plus size={14} />} onClick={() => setDialog("new")} data-cy="proposal-new">
						Nova
					</Button>
				) : undefined
			}
		>
			{proposals.length === 0 ? (
				<Typography variant="body2" color="text.secondary">
					Nenhuma proposta registrada.
				</Typography>
			) : (
				<div className="space-y-2">
					{proposals.map((p) => (
						<ProposalRow key={p.id} lead={lead} proposal={p} onEdit={() => setDialog(p)} />
					))}
				</div>
			)}
			<ProposalDialog
				lead={lead}
				proposal={dialog === "new" ? null : dialog}
				open={dialog !== null}
				onClose={() => setDialog(null)}
			/>
		</InfoCard>
	);
}

function ProposalRow({ lead, proposal, onEdit }: { lead: Lead; proposal: Proposal; onEdit: () => void }) {
	const notify = useNotify();
	const dialogs = useLeadDialogs();
	const [save] = useSaveProposalMutation();
	const [remove] = useDeleteProposalMutation();
	const [anchor, setAnchor] = useState<HTMLElement | null>(null);
	const meta = STATUS_META[proposal.status];

	const move = async (to: ProposalStatus) => {
		setAnchor(null);
		try {
			await save({ leadId: lead.id, id: proposal.id, status: to }).unwrap();
			notify.success(`Proposta ${STATUS_META[to].label.toLowerCase()}`);
		} catch (error) {
			notify.apiError(error);
		}
	};

	const handleDelete = async () => {
		setAnchor(null);
		try {
			await remove({ leadId: lead.id, id: proposal.id }).unwrap();
			notify.success("Rascunho excluído");
		} catch (error) {
			notify.apiError(error);
		}
	};

	return (
		<div className="flex items-start gap-2 rounded-lg p-2" style={{ border: "1px solid var(--mui-palette-divider)" }}>
			<FileText size={16} strokeWidth={1.5} className="mt-1 shrink-0" aria-hidden />
			<div className="flex-1 min-w-0">
				<div className="flex flex-wrap items-center gap-1.5">
					<Typography variant="body2" className="font-medium">
						{proposal.plan} · {BILLING_CYCLE_LABELS[proposal.billingCycle].toLowerCase()}
					</Typography>
					<Chip size="small" color={meta.color} variant="outlined" label={meta.label} />
				</div>
				<Typography variant="caption" color="text.secondary" component="p">
					{formatCurrency(proposal.monthlyValue)}/mês
					{proposal.discountPct ? ` · ${proposal.discountPct.toLocaleString("pt-BR")}% de desconto` : ""}
					{proposal.sentAt ? ` · enviada em ${formatShortDate(proposal.sentAt)}` : ""}
					{proposal.validUntil ? ` · válida até ${formatShortDate(proposal.validUntil)}` : ""}
				</Typography>
				{proposal.status === "ACCEPTED" && lead.status === "OPEN" && (
					<Button size="small" color="success" className="mt-1" onClick={() => dialogs.openWin(lead)}>
						Marcar venda como ganha
					</Button>
				)}
			</div>
			<IconButton size="small" aria-label="Ações da proposta" onClick={(e) => setAnchor(e.currentTarget)}>
				<EllipsisVertical size={16} />
			</IconButton>
			<Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
				{ACTIONS[proposal.status].map((a) => (
					<MenuItem key={a.to} dense onClick={() => move(a.to)}>
						{a.label}
					</MenuItem>
				))}
				{proposal.status === "DRAFT" && (
					<MenuItem
						dense
						onClick={() => {
							setAnchor(null);
							onEdit();
						}}
					>
						Editar
					</MenuItem>
				)}
				{proposal.status === "DRAFT" && (
					<MenuItem dense onClick={handleDelete}>
						Excluir rascunho
					</MenuItem>
				)}
			</Menu>
		</div>
	);
}

function ProposalDialog({
	lead,
	proposal,
	open,
	onClose,
}: { lead: Lead; proposal: Proposal | null; open: boolean; onClose: () => void }) {
	const notify = useNotify();
	const { plans, quote } = useTerms();
	const [save, { isLoading }] = useSaveProposalMutation();
	const [plan, setPlan] = useState("");
	const [cycle, setCycle] = useState<BillingCycle>("MONTHLY");
	const [value, setValue] = useState("");
	const [validUntil, setValidUntil] = useState("");
	const [notes, setNotes] = useState("");

	useEffect(() => {
		if (!open) return;
		setPlan(proposal?.plan ?? lead.plan ?? plans[0]?.name ?? "");
		setCycle(proposal?.billingCycle ?? lead.billingCycle ?? "MONTHLY");
		setValue(String(proposal?.monthlyValue ?? lead.estimatedValue ?? ""));
		setValidUntil(proposal?.validUntil ? proposal.validUntil.slice(0, 10) : "");
		setNotes(proposal?.notes ?? "");
	}, [open, proposal, lead, plans]);

	const reference = quote(plan, cycle, lead.campaignId);
	const pickPrice = (nextPlan: string, nextCycle: BillingCycle) => {
		const price = quote(nextPlan, nextCycle, lead.campaignId)?.price;
		if (price !== null && price !== undefined) setValue(String(price));
	};

	const submit = async (status: ProposalStatus) => {
		const monthlyValue = Number(value);
		if (!plan || !Number.isFinite(monthlyValue) || value === "") {
			notify.apiError(null, "Informe o plano e o valor mensal");
			return;
		}
		try {
			await save({
				leadId: lead.id,
				id: proposal?.id,
				plan,
				billingCycle: cycle,
				monthlyValue,
				validUntil: validUntil ? new Date(`${validUntil}T12:00:00`).toISOString() : null,
				notes: notes.trim() || null,
				status,
			}).unwrap();
			notify.success(status === "SENT" ? "Proposta registrada como enviada" : "Rascunho salvo");
			onClose();
		} catch (error) {
			notify.apiError(error);
		}
	};

	return (
		<Dialog open={open} onClose={isLoading ? undefined : onClose} maxWidth="xs" data-cy="proposal-dialog">
			<DialogTitle onClose={onClose} subtitle={lead.companyName ?? lead.name}>
				{proposal ? "Editar proposta" : "Nova proposta"}
			</DialogTitle>
			<DialogContent>
				<div className="grid grid-cols-2 gap-3 pt-1">
					<TextField
						select
						size="small"
						label="Plano"
						value={plan}
						onChange={(e) => {
							setPlan(e.target.value);
							pickPrice(e.target.value, cycle);
						}}
					>
						{planOptions(plans, plan).map((o) => (
							<MenuItem key={o.value} value={o.value}>
								{o.label}
							</MenuItem>
						))}
					</TextField>
					<TextField
						select
						size="small"
						label="Ciclo"
						value={cycle}
						onChange={(e) => {
							const next = e.target.value as BillingCycle;
							setCycle(next);
							pickPrice(plan, next);
						}}
					>
						{(["MONTHLY", "ANNUAL"] as const).map((c) => (
							<MenuItem key={c} value={c}>
								{BILLING_CYCLE_LABELS[c]}
							</MenuItem>
						))}
					</TextField>
					<TextField
						className="col-span-2"
						size="small"
						type="number"
						label="Valor mensal proposto"
						value={value}
						onChange={(e) => setValue(e.target.value)}
						helperText={describeQuote(reference) ?? " "}
						slotProps={{
							input: { startAdornment: <InputAdornment position="start">R$</InputAdornment> },
							htmlInput: { min: 0, step: 0.01 },
						}}
					/>
					<TextField
						className="col-span-2"
						size="small"
						type="date"
						label="Válida até"
						value={validUntil}
						onChange={(e) => setValidUntil(e.target.value)}
						slotProps={{ inputLabel: { shrink: true } }}
					/>
					<TextField
						className="col-span-2"
						size="small"
						label="Observações"
						value={notes}
						onChange={(e) => setNotes(e.target.value)}
						multiline
						minRows={2}
					/>
				</div>
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={() => submit("DRAFT")} loading={isLoading}>
					Salvar rascunho
				</Button>
				<Button onClick={() => submit("SENT")} loading={isLoading} data-cy="proposal-save-sent">
					Registrar como enviada
				</Button>
			</DialogActions>
		</Dialog>
	);
}
