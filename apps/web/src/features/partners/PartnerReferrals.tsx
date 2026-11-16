import { LoadingContent } from "@/components/feedback/LoadingContent";
import { EmptyState } from "@/components/ui/EmptyState";
import { StageChip } from "@/components/ui/StageChip";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { useNotify } from "@/hooks/useNotify";
import type { CommissionStatus, Lead } from "@/store/api/@types/lead.types";
import { useGetLeadsQuery, useUpdateReferralCommissionMutation } from "@/store/api/hooks";
import { formatCurrency, formatShortDate } from "@/utils/formatters";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { Handshake, Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { COMMISSION_STATUS_META, describeCommission, describeDiscount } from "./agreement";

function Stat({ label, value }: { label: string; value: string | number }) {
	return (
		<div>
			<Typography variant="caption" color="text.secondary" component="div">
				{label}
			</Typography>
			<Typography variant="h6" fontWeight={700} className="tabular-nums">
				{value}
			</Typography>
		</div>
	);
}

/** Status da remuneração da venda indicada; clicar permite marcar como paga, pendente ou não se aplica. */
function CommissionStatusChip({ lead, partnerId }: { lead: Lead; partnerId: number }) {
	const notify = useNotify();
	const [anchor, setAnchor] = useState<HTMLElement | null>(null);
	const [update, { isLoading }] = useUpdateReferralCommissionMutation();
	if (lead.status !== "WON") {
		return (
			<Typography variant="caption" color="text.secondary">
				Na venda
			</Typography>
		);
	}
	const status = lead.commissionStatus ?? "NOT_APPLICABLE";
	const meta = COMMISSION_STATUS_META[status];
	const change = async (commissionStatus: CommissionStatus) => {
		setAnchor(null);
		try {
			await update({ id: lead.id, partnerId, commissionStatus }).unwrap();
			notify.success(`Remuneração: ${COMMISSION_STATUS_META[commissionStatus].label.toLowerCase()}`);
		} catch (error) {
			notify.apiError(error);
		}
	};
	return (
		<>
			<Chip
				size="small"
				color={meta.color}
				variant={status === "PAID" ? "filled" : "outlined"}
				label={
					status === "PAID" && lead.commissionPaidAt ? `Paga em ${formatShortDate(lead.commissionPaidAt)}` : meta.label
				}
				onClick={(e) => {
					e.stopPropagation();
					setAnchor(e.currentTarget);
				}}
				disabled={isLoading}
				data-cy={`commission-status-${lead.id}`}
			/>
			<Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} onClick={(e) => e.stopPropagation()}>
				{(Object.keys(COMMISSION_STATUS_META) as CommissionStatus[]).map((s) => (
					<MenuItem key={s} dense selected={s === status} onClick={() => change(s)}>
						{s === "PAID" ? "Marcar como paga (hoje)" : COMMISSION_STATUS_META[s].label}
					</MenuItem>
				))}
			</Menu>
		</>
	);
}

/** Clientes que o parceiro indicou e o resultado de cada um. */
export function PartnerReferrals({ partner, onNewReferral }: { partner: Lead; onNewReferral: () => void }) {
	const navigate = useNavigate();
	const { data, isLoading } = useGetLeadsQuery({
		referredById: partner.id,
		status: "ALL",
		kind: "ALL",
		take: 500,
		orderByColumn: "createdAt",
	});
	const leads = data?.data ?? [];
	const won = leads.filter((l) => l.status === "WON");
	const wonValue = won.reduce((acc, l) => acc + (l.estimatedValue ?? 0), 0);
	const commissionTotal = (status: CommissionStatus) =>
		won.filter((l) => l.commissionStatus === status).reduce((acc, l) => acc + (l.commissionAmount ?? 0), 0);
	const discountLabel = describeDiscount(partner);
	const commissionLabel = describeCommission(partner);

	return (
		<Paper className="rounded-xl p-4 space-y-4" sx={{ border: 1, borderColor: "divider" }}>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div>
					<Typography variant="subtitle2" fontWeight={700}>
						Indicações do parceiro
					</Typography>
					<Typography variant="caption" color="text.secondary" component="div">
						Vendemos por meio do parceiro: cada cliente indicado entra no funil normalmente.
					</Typography>
					{(discountLabel || commissionLabel) && (
						<Typography variant="caption" color="text.secondary" component="div">
							{[discountLabel && `Desconto: ${discountLabel}`, commissionLabel && `Remuneração: ${commissionLabel}`]
								.filter(Boolean)
								.join(" · ")}
						</Typography>
					)}
				</div>
				<Button
					size="small"
					startIcon={<Plus size={16} strokeWidth={1.5} />}
					onClick={onNewReferral}
					data-cy="partner-new-referral"
				>
					Nova indicação
				</Button>
			</div>
			<div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
				<Stat label="Indicações" value={leads.length} />
				<Stat label="Em aberto" value={leads.filter((l) => l.status === "OPEN").length} />
				<Stat label="Vendas" value={won.length} />
				<Stat label="Receita gerada" value={`${formatCurrency(wonValue)}/mês`} />
				<Stat label="A pagar" value={formatCurrency(commissionTotal("PENDING"))} />
				<Stat label="Pago" value={formatCurrency(commissionTotal("PAID"))} />
			</div>
			{isLoading ? (
				<LoadingContent />
			) : leads.length === 0 ? (
				<EmptyState
					icon={<Handshake size={36} strokeWidth={1.5} />}
					title="Nenhuma indicação ainda"
					description="Cadastre aqui os clientes que o parceiro trouxer, ou escolha o parceiro em “Indicado por” ao editar um lead."
				/>
			) : (
				<div className="overflow-x-auto">
					<Table size="small">
						<TableHead>
							<TableRow>
								<TableCell>Cliente</TableCell>
								<TableCell>Situação</TableCell>
								<TableCell>Responsável</TableCell>
								<TableCell align="right">Valor/mês</TableCell>
								<TableCell align="right">Desconto</TableCell>
								<TableCell align="right">Remuneração</TableCell>
								<TableCell>Status</TableCell>
								<TableCell>Indicado em</TableCell>
							</TableRow>
						</TableHead>
						<TableBody>
							{leads.map((lead) => (
								<TableRow
									key={lead.id}
									hover
									className="cursor-pointer"
									onClick={() => navigate(`/leads/${lead.id}`)}
									data-cy={`referral-${lead.id}`}
								>
									<TableCell>
										<Typography variant="body2" fontWeight={600} noWrap>
											{lead.companyName ?? lead.name}
										</Typography>
										<Typography variant="caption" color="text.secondary" noWrap component="div">
											{lead.name}
										</Typography>
									</TableCell>
									<TableCell>
										<StageChip stage={lead.stage} status={lead.status} />
									</TableCell>
									<TableCell>
										{lead.owner ? (
											<span className="inline-flex items-center gap-2">
												<UserAvatar user={lead.owner} size={22} />
												<Typography variant="body2" noWrap>
													{lead.owner.name}
												</Typography>
											</span>
										) : (
											<Typography variant="body2" color="text.secondary">
												Sem responsável
											</Typography>
										)}
									</TableCell>
									<TableCell align="right" className="tabular-nums">
										{lead.estimatedValue !== null ? formatCurrency(lead.estimatedValue) : "N/A"}
									</TableCell>
									<TableCell align="right" className="tabular-nums">
										{lead.referralDiscount !== null ? `${formatCurrency(lead.referralDiscount)}/mês` : "—"}
									</TableCell>
									<TableCell align="right" className="tabular-nums">
										{lead.commissionAmount !== null ? formatCurrency(lead.commissionAmount) : "—"}
									</TableCell>
									<TableCell>
										<CommissionStatusChip lead={lead} partnerId={partner.id} />
									</TableCell>
									<TableCell>{formatShortDate(lead.createdAt)}</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
			)}
		</Paper>
	);
}
