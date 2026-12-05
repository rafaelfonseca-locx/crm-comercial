import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { EmptyState } from "@/components/ui/EmptyState";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { useDealDialogs } from "@/features/deals/DealDialogsProvider";
import { DealFilterBar, useDealFilters } from "@/features/deals/DealFilterBar";
import { StageChip, StatusChip, TemperatureDot, formatMonth, toNumber } from "@/features/deals/components";
import { DECLINE_LABELS } from "@/features/deals/constants";
import { useGetDealsQuery } from "@/store/api/endpoints";
import { formatCurrency, timeAgo } from "@/utils/formatters";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { Plus, Rows3 } from "lucide-react";
import { useNavigate } from "react-router";

export function DealsPage() {
	const navigate = useNavigate();
	const { openCreateDeal } = useDealDialogs();
	const [filters, setFilters] = useDealFilters("dealsFilters");
	const { data, isLoading } = useGetDealsQuery({ ...filters, status: filters.status || "OPEN,STAND_BY" });
	const deals = data?.data ?? [];
	const total = deals.reduce((acc, d) => acc + toNumber(d.amount), 0);

	return (
		<PageSimple
			header={
				<div className="space-y-3">
					<PageHeader>
						<PageTitle
							title="Negócios"
							icon={<Rows3 size={18} />}
							subInfo={`${deals.length} negócio(s) · ${formatCurrency(total)}`}
						/>
						<Button startIcon={<Plus size={16} />} onClick={() => openCreateDeal()}>
							Novo negócio
						</Button>
					</PageHeader>
					<DealFilterBar filters={filters} onChange={setFilters} statusOptions="all" />
				</div>
			}
			content={
				isLoading ? (
					<LoadingContent />
				) : deals.length === 0 ? (
					<EmptyState title="Nenhum negócio com esses filtros" />
				) : (
					<TableContainer component={Paper} variant="outlined">
						<Table size="small">
							<TableHead>
								<TableRow>
									<TableCell>Empresa</TableCell>
									<TableCell>Serviço</TableCell>
									<TableCell>Etapa</TableCell>
									<TableCell>Situação</TableCell>
									<TableCell align="right">Valor</TableCell>
									<TableCell>Mês previsto</TableCell>
									<TableCell>Farol</TableCell>
									<TableCell>Responsável</TableCell>
									<TableCell>Último contato</TableCell>
								</TableRow>
							</TableHead>
							<TableBody>
								{deals.map((deal) => (
									<TableRow
										key={deal.id}
										hover
										className="cursor-pointer"
										onClick={() => navigate(`/negocios/${deal.id}`)}
									>
										<TableCell>
											<Typography variant="body2" className="font-semibold">
												{deal.company.name}
											</Typography>
										</TableCell>
										<TableCell>
											<Typography variant="body2">{deal.service.name}</Typography>
											<Typography variant="caption" color="text.secondary">
												{deal.service.line}
											</Typography>
										</TableCell>
										<TableCell>
											<StageChip stage={deal.stage} />
										</TableCell>
										<TableCell>
											<StatusChip status={deal.status} />
											{deal.declineReason && (
												<Typography variant="caption" color="text.secondary" component="div">
													{DECLINE_LABELS[deal.declineReason]}
												</Typography>
											)}
										</TableCell>
										<TableCell align="right">{formatCurrency(toNumber(deal.amount))}</TableCell>
										<TableCell>
											{formatMonth(deal.expectedMonth)}
											{deal.expectedMonthChanges > 0 && (
												<Typography variant="caption" color="warning.main" component="div">
													adiado {deal.expectedMonthChanges}x
												</Typography>
											)}
										</TableCell>
										<TableCell>
											<TemperatureDot value={deal.temperature} withLabel />
										</TableCell>
										<TableCell>
											<div className="flex items-center gap-2">
												<UserAvatar user={deal.owner} size={24} tooltip={false} />
												<span className="text-sm">{deal.owner?.name ?? "Sem responsável"}</span>
											</div>
										</TableCell>
										<TableCell>{deal.lastContactAt ? timeAgo(deal.lastContactAt) : "Nunca"}</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</TableContainer>
				)
			}
		/>
	);
}
