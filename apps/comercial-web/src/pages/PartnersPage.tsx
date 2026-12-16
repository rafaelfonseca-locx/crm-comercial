import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { SimpleSelect, toNumber } from "@/features/deals/components";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import {
	useGetCommissionsQuery,
	useGetPartnersQuery,
	useSavePartnerMutation,
	useUpdateCommissionMutation,
} from "@/store/api/salesApi";
import type { CommissionStatus, Partner, PartnerInput, PartnerKind } from "@/store/api/types";
import { formatCurrency, formatShortDate } from "@/utils/formatters";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Handshake, Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

const KIND_LABELS: Record<PartnerKind, string> = {
	INDICATOR: "Indicação",
	RESELLER: "Revenda",
	ALLIANCE: "Aliança/consultoria",
	OTHER: "Outro",
};
const COMMISSION_META: Record<CommissionStatus, { label: string; color: "default" | "warning" | "info" | "success" }> =
	{
		PENDING: { label: "A pagar", color: "warning" },
		APPROVED: { label: "Liberada", color: "info" },
		PAID: { label: "Paga", color: "success" },
		CANCELED: { label: "Cancelada", color: "default" },
	};

const EMPTY: PartnerInput = { name: "", kind: "INDICATOR", commissionPercent: 0, active: true };

function PartnerDialog({ partner, onClose }: { partner: Partner | null; onClose: () => void }) {
	const notify = useNotify();
	const [form, setForm] = useState<PartnerInput>(
		partner ? { ...partner, commissionPercent: toNumber(partner.commissionPercent) } : EMPTY,
	);
	const [save, { isLoading }] = useSavePartnerMutation();
	const set = <K extends keyof PartnerInput>(key: K, value: PartnerInput[K]) => setForm({ ...form, [key]: value });
	const field = (key: "name" | "document" | "contactName" | "email" | "phone", label: string) => (
		<TextField size="small" label={label} value={form[key] ?? ""} onChange={(e) => set(key, e.target.value)} />
	);
	const submit = async () => {
		try {
			await save({ ...form, id: partner?.id }).unwrap();
			notify.success("Parceiro salvo");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose}>{partner ? "Editar parceiro" : "Novo parceiro"}</DialogTitle>
			<DialogContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
				{field("name", "Nome")}
				<SimpleSelect
					label="Tipo"
					value={form.kind}
					onChange={(v) => set("kind", (v ?? "INDICATOR") as PartnerKind)}
					options={Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label }))}
				/>
				{field("document", "CNPJ/CPF")}
				<TextField
					size="small"
					type="number"
					label="Comissão padrão (%)"
					value={form.commissionPercent}
					onChange={(e) => set("commissionPercent", Number(e.target.value || 0))}
				/>
				{field("contactName", "Contato")}
				{field("phone", "Telefone")}
				{field("email", "E-mail")}
				<FormControlLabel
					control={<Checkbox checked={form.active} onChange={(e) => set("active", e.target.checked)} />}
					label="Ativo"
				/>
				<TextField
					size="small"
					label="Acordo e observações"
					value={form.notes ?? ""}
					onChange={(e) => set("notes", e.target.value)}
					multiline
					minRows={3}
					className="sm:col-span-2"
				/>
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose}>Cancelar</Button>
				<Button variant="contained" onClick={submit} disabled={isLoading || !form.name.trim()}>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

function CommissionsTab() {
	const { isManager } = useAuth();
	const notify = useNotify();
	const [status, setStatus] = useState<string | null>("PENDING,APPROVED");
	const { data, isLoading } = useGetCommissionsQuery({ status: status ?? undefined });
	const [update] = useUpdateCommissionMutation();
	const rows = data?.data ?? [];
	const change = async (id: number, next: CommissionStatus) => {
		try {
			await update({ id, status: next }).unwrap();
			notify.success("Comissão atualizada");
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<div className="space-y-3">
			<SimpleSelect
				label="Situação"
				value={status}
				onChange={setStatus}
				options={[
					{ value: "PENDING,APPROVED", label: "A pagar e liberadas" },
					{ value: "PAID", label: "Pagas" },
					{ value: "CANCELED", label: "Canceladas" },
				]}
				emptyLabel="Todas"
				className="w-60"
				fullWidth={false}
			/>
			{isLoading ? (
				<LoadingContent />
			) : rows.length === 0 ? (
				<EmptyState title="Nenhuma comissão" description="Comissões nascem quando um negócio com parceiro é ganho." />
			) : (
				<TableContainer component={Paper} variant="outlined">
					<Table size="small">
						<TableHead>
							<TableRow>
								<TableCell>Parceiro</TableCell>
								<TableCell>Negócio</TableCell>
								<TableCell>Ganho em</TableCell>
								<TableCell align="right">Base</TableCell>
								<TableCell align="right">%</TableCell>
								<TableCell align="right">Comissão</TableCell>
								<TableCell>Situação</TableCell>
								{isManager && <TableCell />}
							</TableRow>
						</TableHead>
						<TableBody>
							{rows.map((c) => (
								<TableRow key={c.id}>
									<TableCell>{c.partner.name}</TableCell>
									<TableCell>
										<Link to={`/negocios/${c.deal.id}`} className="hover:underline">
											{c.deal.company.name} · {c.deal.service.name}
										</Link>
									</TableCell>
									<TableCell>{formatShortDate(c.deal.wonAt)}</TableCell>
									<TableCell align="right">{formatCurrency(toNumber(c.baseAmount))}</TableCell>
									<TableCell align="right">{toNumber(c.percent)}%</TableCell>
									<TableCell align="right" className="font-semibold">
										{formatCurrency(toNumber(c.amount))}
									</TableCell>
									<TableCell>
										<Chip
											size="small"
											color={COMMISSION_META[c.status].color}
											label={COMMISSION_META[c.status].label}
										/>
										{c.paidAt && (
											<Typography variant="caption" component="div" color="text.secondary">
												em {formatShortDate(c.paidAt)}
											</Typography>
										)}
									</TableCell>
									{isManager && (
										<TableCell>
											{c.status === "PENDING" && (
												<Button size="small" onClick={() => change(c.id, "APPROVED")}>
													Liberar
												</Button>
											)}
											{(c.status === "PENDING" || c.status === "APPROVED") && (
												<Button size="small" color="success" onClick={() => change(c.id, "PAID")}>
													Marcar paga
												</Button>
											)}
										</TableCell>
									)}
								</TableRow>
							))}
						</TableBody>
					</Table>
				</TableContainer>
			)}
		</div>
	);
}

/** Parceiros e comissões (T32). */
export function PartnersPage() {
	const { isManager } = useAuth();
	const [tab, setTab] = useState<"partners" | "commissions">("partners");
	const [editing, setEditing] = useState<Partner | null | "new">(null);
	const { data, isLoading } = useGetPartnersQuery({ all: true });
	const partners = data?.data ?? [];
	return (
		<>
			{editing && <PartnerDialog partner={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
			<PageSimple
				header={
					<div className="space-y-2">
						<PageHeader>
							<PageTitle
								title="Parceiros"
								icon={<Handshake size={18} />}
								subInfo="Quem indica ou revende, e as comissões"
							/>
							{isManager && (
								<Button startIcon={<Plus size={16} />} onClick={() => setEditing("new")}>
									Novo parceiro
								</Button>
							)}
						</PageHeader>
						<Tabs value={tab} onChange={(_e, v) => setTab(v)}>
							<Tab value="partners" label="Parceiros" />
							<Tab value="commissions" label="Comissões" />
						</Tabs>
					</div>
				}
				content={
					tab === "commissions" ? (
						<CommissionsTab />
					) : isLoading ? (
						<LoadingContent />
					) : partners.length === 0 ? (
						<EmptyState
							title="Nenhum parceiro cadastrado"
							description="Cadastre quem indica clientes para acompanhar indicações e comissões."
							action={
								<Button startIcon={<Plus size={16} />} onClick={() => setEditing("new")}>
									Novo parceiro
								</Button>
							}
						/>
					) : (
						<div className="grid gap-3 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
							{partners.map((p) => (
								<Paper
									key={p.id}
									variant="outlined"
									className={`p-3 space-y-1 min-w-0 ${p.active ? "" : "opacity-60"}`}
								>
									<div className="flex justify-between gap-2 items-start">
										<Typography variant="subtitle2" className="font-bold break-words min-w-0">
											{p.name}
										</Typography>
										<Chip size="small" label={`${toNumber(p.commissionPercent)}%`} />
									</div>
									<Typography variant="caption" color="text.secondary" component="div" className="break-words">
										{[KIND_LABELS[p.kind], p.contactName, p.phone].filter(Boolean).join(" · ")}
									</Typography>
									<div className="grid grid-cols-2 sm:grid-cols-4 gap-1 text-xs pt-1">
										<div>
											<div className="opacity-60">Em andamento</div>
											<b>{p.openDeals}</b>
										</div>
										<div>
											<div className="opacity-60">Ganhos</div>
											<b>{p.won}</b>
										</div>
										<div>
											<div className="opacity-60">A pagar</div>
											<b>{formatCurrency(p.pending)}</b>
										</div>
										<div>
											<div className="opacity-60">Pago</div>
											<b>{formatCurrency(p.paid)}</b>
										</div>
									</div>
									{isManager && (
										<Button size="small" onClick={() => setEditing(p)}>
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
