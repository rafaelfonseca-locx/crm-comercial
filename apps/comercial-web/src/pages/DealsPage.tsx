import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { EmptyState } from "@/components/ui/EmptyState";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { BulkActionsBar } from "@/features/deals/BulkActionsBar";
import { useDealDialogs } from "@/features/deals/DealDialogsProvider";
import { DealFilterBar, useDealFilters } from "@/features/deals/DealFilterBar";
import { StageChip, formatMonth, toNumber } from "@/features/deals/components";
import { DECLINE_LABELS, STATUS_META, TEMPERATURE_META } from "@/features/deals/constants";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { useGetDealsQuery } from "@/store/api/endpoints";
import { usePurgeDealMutation, useRestoreDealMutation } from "@/store/api/growthApi";
import type { DealListItem, DealStatus } from "@/store/api/types";
import { formatCurrency, formatRelativeDay, timeAgo } from "@/utils/formatters";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { Plus, Rows3 } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";

/** Colunas secundárias somem no celular (empresa, etapa e valor bastam para achar o negócio). */
const WIDE = { display: { xs: "none", md: "table-cell" } } as const;

const STATUS_COLOR: Record<DealStatus, string> = {
	OPEN: "text.secondary",
	STAND_BY: "warning.main",
	WON: "success.main",
	DECLINED: "error.main",
};

/** Próximo passo em frase curta; a temperatura entra como texto só quando está quente. */
function NextStep({ deal }: { deal: DealListItem }) {
	if (deal.status === "WON" || deal.status === "DECLINED") return <span className="opacity-60">-</span>;
	const next = deal.activities[0];
	const overdue = next && new Date(next.dueAt) < new Date();
	return (
		<div className="text-sm leading-tight">
			{next ? (
				<Typography variant="body2" color={overdue ? "error" : undefined} className="line-clamp-2">
					{overdue ? "Atrasado: " : ""}
					{formatRelativeDay(next.dueAt)} · {next.title ?? "Atividade"}
				</Typography>
			) : (
				<Typography variant="body2" color="warning.main">
					Sem próximo passo
				</Typography>
			)}
			{deal.temperature === "HOT" && (
				<Typography variant="caption" color="text.secondary">
					{TEMPERATURE_META.HOT.label}
				</Typography>
			)}
		</div>
	);
}

export function DealsPage() {
	const navigate = useNavigate();
	const { openCreateDeal } = useDealDialogs();
	const { isManager } = useAuth();
	const notify = useNotify();
	const [filters, setFilters] = useDealFilters("dealsFilters");
	const [params, setParams] = useSearchParams();
	const [archived, setArchived] = useState(false);
	const [selected, setSelected] = useState<number[]>([]);
	const [restore] = useRestoreDealMutation();
	const [purge] = usePurgeDealMutation();
	// Drill-down: números do painel abrem esta lista já filtrada (?status=&ownerId=&stage=&serviceId=)
	const drill = useMemo(() => {
		const keys = ["status", "ownerId", "stage", "serviceId", "line", "label"];
		const entries = keys.map((k) => [k, params.get(k)] as const).filter(([, v]) => v);
		return entries.length ? (Object.fromEntries(entries) as Record<string, string | undefined>) : null;
	}, [params]);
	const query = drill
		? {
				status: drill.status || "OPEN,STAND_BY,WON,DECLINED",
				ownerId: drill.ownerId,
				stage: drill.stage,
				serviceId: drill.serviceId ? Number(drill.serviceId) : undefined,
				line: drill.line,
			}
		: { ...filters, status: filters.status || "OPEN,STAND_BY" };
	const { data, isLoading } = useGetDealsQuery(
		archived ? { archived: true, status: "OPEN,STAND_BY,WON,DECLINED" } : query,
	);
	const deals = data?.data ?? [];
	const total = deals.reduce((acc, d) => acc + toNumber(d.amount), 0);
	const allSelected = deals.length > 0 && selected.length === deals.length;
	const toggle = (id: number) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
	const handleRestore = async (id: number) => {
		try {
			await restore(id).unwrap();
			notify.success("Negócio restaurado");
		} catch (err) {
			notify.apiError(err);
		}
	};
	const handlePurge = async (id: number) => {
		if (!window.confirm("Excluir de vez? Isso apaga o histórico do negócio e não pode ser desfeito.")) return;
		try {
			await purge(id).unwrap();
			notify.success("Negócio excluído");
		} catch (err) {
			notify.apiError(err);
		}
	};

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
						<Button startIcon={<Plus size={16} />} onClick={() => openCreateDeal()} sx={{ display: { lg: "none" } }}>
							Novo negócio
						</Button>
					</PageHeader>
					{drill ? (
						<Chip
							color="primary"
							variant="outlined"
							label={`Filtro vindo do painel${drill.label ? `: ${drill.label}` : ""}`}
							onDelete={() => setParams({})}
						/>
					) : (
						<DealFilterBar filters={filters} onChange={setFilters} statusOptions="all" />
					)}
					{isManager && (
						<FormControlLabel
							control={
								<Switch
									size="small"
									checked={archived}
									onChange={(e) => {
										setArchived(e.target.checked);
										setSelected([]);
									}}
								/>
							}
							label="Ver arquivados"
						/>
					)}
				</div>
			}
			content={
				isLoading ? (
					<LoadingContent />
				) : deals.length === 0 ? (
					<EmptyState
						title="Nenhum negócio com esses filtros"
						description="Tente outra busca ou limpe os filtros."
						action={
							<div className="flex gap-2 justify-center">
								<Button
									variant="outlined"
									onClick={() => setFilters({ ...filters, search: "", line: "", temperature: "", status: "" })}
								>
									Limpar filtros
								</Button>
								<Button startIcon={<Plus size={16} />} onClick={() => openCreateDeal()}>
									Novo negócio
								</Button>
							</div>
						}
					/>
				) : (
					<>
						{!archived && <BulkActionsBar ids={selected} onDone={() => setSelected([])} />}
						<TableContainer component={Paper} variant="outlined">
							<Table size="small">
								<TableHead>
									<TableRow>
										<TableCell padding="checkbox">
											{!archived && (
												<Checkbox
													size="small"
													checked={allSelected}
													indeterminate={selected.length > 0 && !allSelected}
													onChange={() => setSelected(allSelected ? [] : deals.map((d) => d.id))}
													inputProps={{ "aria-label": "Selecionar todos" }}
												/>
											)}
										</TableCell>
										<TableCell>Empresa</TableCell>
										<TableCell sx={WIDE}>Serviço</TableCell>
										<TableCell>Etapa</TableCell>
										<TableCell align="right">Valor</TableCell>
										<TableCell sx={WIDE}>Mês previsto</TableCell>
										<TableCell sx={WIDE}>Próximo passo</TableCell>
										<TableCell sx={WIDE}>Responsável</TableCell>
										<TableCell sx={archived ? undefined : WIDE}>{archived ? "Ações" : "Último contato"}</TableCell>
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
											<TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
												{archived ? null : (
													<Checkbox
														size="small"
														checked={selected.includes(deal.id)}
														onChange={() => toggle(deal.id)}
														inputProps={{ "aria-label": `Selecionar ${deal.company.name}` }}
													/>
												)}
											</TableCell>
											<TableCell>
												<Typography variant="body2" className="font-semibold">
													{deal.company.name}
												</Typography>
												<Typography variant="caption" color="text.secondary" className="md:hidden">
													{deal.service.name}
												</Typography>
											</TableCell>
											<TableCell sx={WIDE}>
												<Typography variant="body2">{deal.service.name}</Typography>
												<Typography variant="caption" color="text.secondary">
													{deal.service.line}
												</Typography>
											</TableCell>
											<TableCell>
												<StageChip stage={deal.stage} />
												{deal.status !== "OPEN" && (
													<Typography
														variant="caption"
														color={STATUS_COLOR[deal.status]}
														component="div"
														className="whitespace-nowrap"
													>
														{STATUS_META[deal.status].label}
														{deal.declineReason ? `: ${DECLINE_LABELS[deal.declineReason]}` : ""}
													</Typography>
												)}
											</TableCell>
											<TableCell align="right">{formatCurrency(toNumber(deal.amount))}</TableCell>
											<TableCell sx={WIDE}>
												{formatMonth(deal.expectedMonth)}
												{deal.expectedMonthChanges > 0 && (
													<Typography variant="caption" color="warning.main" component="div">
														adiado {deal.expectedMonthChanges}x
													</Typography>
												)}
											</TableCell>
											<TableCell sx={WIDE}>
												<NextStep deal={deal} />
											</TableCell>
											<TableCell sx={WIDE}>
												<div className="flex items-center gap-2">
													<UserAvatar user={deal.owner} size={24} tooltip={false} />
													<span className="text-sm">{deal.owner?.name ?? "Sem responsável"}</span>
												</div>
											</TableCell>
											<TableCell sx={archived ? undefined : WIDE} onClick={(e) => archived && e.stopPropagation()}>
												{archived ? (
													<div className="flex gap-1">
														<Button size="small" onClick={() => handleRestore(deal.id)}>
															Restaurar
														</Button>
														<Button size="small" color="error" onClick={() => handlePurge(deal.id)}>
															Excluir
														</Button>
													</div>
												) : deal.lastContactAt ? (
													timeAgo(deal.lastContactAt)
												) : (
													"Nunca"
												)}
											</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						</TableContainer>
					</>
				)
			}
		/>
	);
}
