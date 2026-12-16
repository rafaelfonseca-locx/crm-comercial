import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageActions, PageHeader, PageSimple } from "@/components/layout/Page";
import { EmptyState } from "@/components/ui/EmptyState";
import { StageChip } from "@/components/ui/StageChip";
import { ActivityComposer } from "@/features/leads/components/details/ActivityComposer";
import { ActivityTimeline, UpcomingActivities } from "@/features/leads/components/details/ActivityTimeline";
import {
	ContactCard,
	OpportunityCard,
	OriginCard,
	QualificationCard,
} from "@/features/leads/components/details/InfoCards";
import { NextStepPanel } from "@/features/leads/components/details/NextStepPanel";
import { ProposalsCard } from "@/features/leads/components/details/ProposalsCard";
import { StageHistory } from "@/features/leads/components/details/StageHistory";
import { StagePath } from "@/features/leads/components/details/StagePath";
import { TeamCard } from "@/features/leads/components/details/TeamCard";
import { TrialPanel } from "@/features/leads/components/details/TrialPanel";
import { useLeadDialogs } from "@/features/leads/components/dialogs/LeadDialogsProvider";
import { AgreementCard } from "@/features/partners/AgreementCard";
import { PartnerReferrals } from "@/features/partners/PartnerReferrals";
import { PostSaleCard } from "@/features/postsale/PostSaleCard";
import { ConditionsCard } from "@/features/terms/ConditionsCard";
import { getTrialProgress, trialDaysLeftLabel } from "@/features/trials/trialProgress";
import { useAskDialog } from "@/hooks/useAskDialog";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { usePersistentState } from "@/hooks/usePersistentState";
import {
	useArchiveLeadMutation,
	useClaimLeadMutation,
	useDeleteLeadPermanentlyMutation,
	useGetLeadByIdQuery,
	useReopenLeadMutation,
	useRestoreLeadMutation,
	useSetLeadKindMutation,
} from "@/store/api/hooks";
import { formatCurrency, formatShortDate } from "@/utils/formatters";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import {
	Archive,
	ArrowLeft,
	CalendarPlus,
	CircleCheck,
	CircleX,
	EllipsisVertical,
	FlaskConical,
	Handshake,
	Pencil,
	Plus,
	RotateCcw,
	Sprout,
	Trash2,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";

const TABS = ["atividades", "trial", "historico", "indicacoes"] as const;
type TabKey = (typeof TABS)[number];
type SideTab = "resumo" | "proposta" | "contato";

export function LeadDetailsPage() {
	const { id } = useParams();
	const leadId = Number(id);
	const navigate = useNavigate();
	const notify = useNotify();
	const { isManager, isAdmin } = useAuth();
	const { ask, askBeforeDelete } = useAskDialog();
	const dialogs = useLeadDialogs();
	const [searchParams, setSearchParams] = useSearchParams();
	const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
	const { data, isLoading, isError } = useGetLeadByIdQuery(leadId, { skip: !Number.isInteger(leadId) });
	const [reopenLead, { isLoading: isReopening }] = useReopenLeadMutation();
	const [archiveLead] = useArchiveLeadMutation();
	const [restoreLead, { isLoading: isRestoring }] = useRestoreLeadMutation();
	const [deleteLeadPermanently] = useDeleteLeadPermanentlyMutation();
	const [claimLead, { isLoading: isClaiming }] = useClaimLeadMutation();

	const [setLeadKind] = useSetLeadKindMutation();
	const isPartner = data?.data.kind === "PARTNER";

	// Parceiro abre nas indicações; cliente em potencial, nas atividades
	const [sideTab, setSideTab] = usePersistentState<SideTab>("lead.side-tab", "resumo");
	const defaultTab: TabKey = isPartner ? "indicacoes" : "atividades";
	const allowedTabs: readonly TabKey[] = isPartner
		? ["indicacoes", "atividades"]
		: ["atividades", "trial", "historico"];
	const tabParam = searchParams.get("aba") as TabKey | null;
	const tab: TabKey = tabParam && allowedTabs.includes(tabParam) ? tabParam : defaultTab;
	const setTab = (value: TabKey) => setSearchParams(value === defaultTab ? {} : { aba: value }, { replace: true });

	if (isLoading) return <LoadingContent />;
	if (isError || !data) {
		return (
			<EmptyState
				title="Lead não encontrado"
				description="Ele pode ter sido excluído ou o link está incorreto."
				action={
					<Button component={Link} to="/pipeline" variant="outlined" color="inherit">
						Voltar ao pipeline
					</Button>
				}
			/>
		);
	}

	const lead = data.data;
	const isOpen = lead.status === "OPEN";
	const activeTrial = lead.trial?.status === "ACTIVE" ? getTrialProgress(lead.trial) : null;

	const handleReopen = async () => {
		try {
			await reopenLead(lead.id).unwrap();
			notify.success("Lead reaberto");
		} catch (error) {
			notify.apiError(error);
		}
	};

	const handleClaim = async () => {
		try {
			await claimLead(lead.id).unwrap();
			notify.success("Lead assumido com sucesso");
		} catch (error) {
			notify.apiError(error);
		}
	};

	const handleToggleKind = async () => {
		setMenuAnchor(null);
		const kind = isPartner ? "PROSPECT" : "PARTNER";
		try {
			await setLeadKind({ id: lead.id, kind }).unwrap();
			notify.success(
				kind === "PARTNER"
					? "Marcado como parceiro: saiu do funil de vendas"
					: "Voltou ao funil como cliente em potencial",
			);
			setSearchParams({}, { replace: true });
		} catch (error) {
			notify.apiError(error);
		}
	};

	const handleArchive = () => {
		setMenuAnchor(null);
		ask({
			title: "Arquivar lead",
			subtitle: `O lead #${lead.id} sai das listas, do pipeline e dos painéis, mas o histórico fica guardado e ele pode ser restaurado na aba Arquivados da lista de leads.`,
			confirmText: "Arquivar",
			onConfirm: async () => {
				try {
					await archiveLead(lead.id).unwrap();
					notify.success("Lead arquivado");
					navigate("/pipeline");
				} catch (error) {
					notify.apiError(error);
				}
			},
		});
	};

	const handleRestore = async () => {
		try {
			await restoreLead(lead.id).unwrap();
			notify.success("Lead restaurado");
		} catch (error) {
			notify.apiError(error);
		}
	};

	const handleDeletePermanently = () => {
		setMenuAnchor(null);
		askBeforeDelete({
			title: "Excluir de vez",
			subtitle: `O lead #${lead.id} e todo o histórico dele (atividades, trial, propostas) serão apagados. Use só para cadastro duplicado ou pedido do próprio contato.`,
			onRemove: async () => {
				try {
					await deleteLeadPermanently(lead.id).unwrap();
					notify.success("Lead excluído de vez");
					navigate("/leads");
				} catch (error) {
					notify.apiError(error);
				}
			},
		});
	};

	return (
		<PageSimple
			header={
				<div className="space-y-4">
					<PageHeader>
						<div className="flex items-start gap-2 min-w-0">
							<IconButton onClick={() => navigate(-1)} aria-label="Voltar" className="mt-0.5">
								<ArrowLeft size={20} strokeWidth={1.5} />
							</IconButton>
							<div className="min-w-0">
								<div className="flex flex-wrap items-center gap-2">
									<Typography component="h1" className="text-xl font-bold truncate">
										{lead.companyName ?? lead.name}
									</Typography>
									{isPartner ? (
										<Chip
											size="small"
											color="info"
											variant="outlined"
											icon={<Handshake size={14} strokeWidth={1.5} />}
											label="Parceiro"
											data-cy="lead-partner-chip"
										/>
									) : (
										<StageChip stage={lead.stage} status={lead.status} />
									)}
									{!isPartner && activeTrial && (
										<Chip
											size="small"
											icon={<FlaskConical size={13} strokeWidth={1.5} />}
											color={activeTrial.isExpired ? "error" : activeTrial.isEndingSoon ? "warning" : "default"}
											variant="outlined"
											label={`Trial · ${trialDaysLeftLabel(activeTrial.daysLeft)}`}
										/>
									)}
								</div>
								<Typography variant="body2" color="text.secondary" className="truncate">
									#{lead.id} · {lead.name}
									{lead.jobTitle ? ` · ${lead.jobTitle}` : ""}
									{!isPartner && lead.estimatedValue !== null ? ` · ${formatCurrency(lead.estimatedValue)}/mês` : ""}
								</Typography>
							</div>
						</div>
						<PageActions>
							{isPartner ? (
								<>
									<Button
										variant="outlined"
										color="inherit"
										startIcon={<CalendarPlus size={16} strokeWidth={1.5} />}
										onClick={() => dialogs.openScheduleMeeting(lead)}
									>
										Agendar reunião
									</Button>
									<Button
										startIcon={<Plus size={16} strokeWidth={1.5} />}
										onClick={() => dialogs.openCreateReferral(lead.id)}
										data-cy="lead-action-referral"
									>
										Nova indicação
									</Button>
								</>
							) : isOpen ? (
								<>
									<Button
										variant="outlined"
										color="inherit"
										startIcon={<CalendarPlus size={16} strokeWidth={1.5} />}
										onClick={() => dialogs.openScheduleMeeting(lead)}
										data-cy="lead-action-meeting"
									>
										Agendar reunião
									</Button>
									{!activeTrial && (
										<Button
											variant="outlined"
											color="inherit"
											startIcon={<FlaskConical size={16} strokeWidth={1.5} />}
											onClick={() => dialogs.openStartTrial(lead)}
											data-cy="lead-action-trial"
										>
											Iniciar trial
										</Button>
									)}
									<Button
										variant="outlined"
										color="error"
										startIcon={<CircleX size={16} strokeWidth={1.5} />}
										onClick={() => dialogs.openLose(lead)}
										data-cy="lead-action-lose"
									>
										Perdido
									</Button>
									<Button
										color="success"
										startIcon={<CircleCheck size={16} strokeWidth={1.5} />}
										onClick={() => dialogs.openWin(lead)}
										data-cy="lead-action-win"
									>
										Ganho
									</Button>
								</>
							) : (
								<Button
									variant="outlined"
									color="inherit"
									startIcon={<RotateCcw size={16} strokeWidth={1.5} />}
									onClick={handleReopen}
									loading={isReopening}
									data-cy="lead-action-reopen"
								>
									{lead.status === "NURTURING" ? "Voltar ao funil" : "Reabrir lead"}
								</Button>
							)}
							<IconButton
								onClick={(e) => setMenuAnchor(e.currentTarget)}
								aria-label="Mais ações"
								data-cy="lead-more-actions"
							>
								<EllipsisVertical size={20} strokeWidth={1.5} />
							</IconButton>
							<Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)}>
								<MenuItem
									dense
									onClick={() => {
										setMenuAnchor(null);
										dialogs.openEditLead(lead);
									}}
								>
									<ListItemIcon>
										<Pencil size={18} strokeWidth={1.5} />
									</ListItemIcon>
									Editar
								</MenuItem>
								{isOpen && !isPartner && (
									<MenuItem
										dense
										onClick={() => {
											setMenuAnchor(null);
											dialogs.openNurture(lead);
										}}
										data-cy="lead-action-nurture"
									>
										<ListItemIcon>
											<Sprout size={18} strokeWidth={1.5} />
										</ListItemIcon>
										Mover para nutrição
									</MenuItem>
								)}
								<MenuItem dense onClick={handleToggleKind} data-cy="lead-action-toggle-partner">
									<ListItemIcon>
										<Handshake size={18} strokeWidth={1.5} />
									</ListItemIcon>
									{isPartner ? "Voltar para o funil (cliente em potencial)" : "Marcar como parceiro"}
								</MenuItem>
								{!lead.archivedAt && (
									<MenuItem dense onClick={handleArchive} disabled={!isManager} data-cy="lead-action-archive">
										<ListItemIcon>
											<Archive size={18} strokeWidth={1.5} />
										</ListItemIcon>
										{isManager ? "Arquivar" : "Arquivar (somente gestão)"}
									</MenuItem>
								)}
								{lead.archivedAt && isAdmin && (
									<MenuItem dense onClick={handleDeletePermanently} data-cy="lead-action-delete">
										<ListItemIcon>
											<Trash2 size={18} strokeWidth={1.5} color="var(--mui-palette-error-main)" />
										</ListItemIcon>
										Excluir de vez
									</MenuItem>
								)}
							</Menu>
						</PageActions>
					</PageHeader>
					{lead.archivedAt && (
						<Alert
							severity="warning"
							icon={<Archive size={20} strokeWidth={1.5} />}
							action={
								isManager ? (
									<Button size="small" color="inherit" onClick={handleRestore} loading={isRestoring}>
										Restaurar
									</Button>
								) : undefined
							}
							data-cy="lead-archived-alert"
						>
							Arquivado em {formatShortDate(lead.archivedAt)}
							{lead.archivedBy ? ` por ${lead.archivedBy.name}` : ""}. Não aparece em listas, funil nem painéis.
						</Alert>
					)}
					{isPartner && (
						<Alert severity="info" icon={<Handshake size={20} strokeWidth={1.5} />}>
							Parceiro: não vendemos para ele, vendemos por ele. Fica fora do pipeline e das vendas; acompanhe aqui as
							indicações que ele trouxer.
						</Alert>
					)}
					{!isPartner && <StagePath lead={lead} onSelect={(stage) => dialogs.requestStageChange(lead, stage)} />}
					{!isPartner && lead.status === "WON" && (
						<Alert
							severity="success"
							icon={<CircleCheck size={20} strokeWidth={1.5} />}
							action={
								isManager ? (
									<Button size="small" color="inherit" onClick={() => dialogs.openWonDate(lead)}>
										Alterar data
									</Button>
								) : undefined
							}
						>
							Venda fechada em {formatShortDate(lead.wonAt)}
							{lead.closedBy ? ` por ${lead.closedBy.name}` : ""}
							{lead.estimatedValue !== null ? ` · ${formatCurrency(lead.estimatedValue)}/mês` : ""}
							{lead.plan ? ` · plano ${lead.plan}` : ""}
						</Alert>
					)}
					{!isPartner && lead.status === "LOST" && (
						<Alert severity="error" icon={<CircleX size={20} strokeWidth={1.5} />}>
							Perdido em {formatShortDate(lead.lostAt)}
							{lead.closedBy ? ` por ${lead.closedBy.name}` : ""} · motivo: {lead.lostReason}
							{lead.lostDetail ? ` (${lead.lostDetail})` : ""}
						</Alert>
					)}
					{!isPartner && lead.status === "NURTURING" && (
						<Alert severity="info" icon={<Sprout size={20} strokeWidth={1.5} />}>
							Em nutrição: fora do pipeline ativo, sem contar como perda
							{lead.resumeAt ? ` · retomar em ${formatShortDate(lead.resumeAt)}` : ""}
						</Alert>
					)}
					{!isPartner && <NextStepPanel lead={lead} />}
					{!lead.owner && (isOpen || isPartner) && (
						<Alert
							severity="warning"
							action={
								<Button
									size="small"
									color="inherit"
									onClick={handleClaim}
									loading={isClaiming}
									data-cy="lead-action-claim"
								>
									Assumir lead
								</Button>
							}
						>
							Este lead está sem responsável.
						</Alert>
					)}
				</div>
			}
			content={
				<div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
					<div className="lg:col-span-8 space-y-4 min-w-0">
						<Tabs value={tab} onChange={(_, v: TabKey) => setTab(v)} aria-label="Seções do lead">
							{isPartner && <Tab value="indicacoes" label="Indicações" data-cy="tab-referrals" />}
							<Tab value="atividades" label="Atividades" data-cy="tab-activities" />
							{!isPartner && (
								<Tab
									value="trial"
									label={
										<span className="flex items-center gap-1.5">
											Trial
											{activeTrial &&
												(activeTrial.isEndingSoon || activeTrial.isExpired || activeTrial.overdueItems > 0) && (
													<span
														className="w-2 h-2 rounded-full bg-[var(--mui-palette-warning-main)]"
														aria-label="requer atenção"
													/>
												)}
										</span>
									}
									data-cy="tab-trial"
								/>
							)}
							{!isPartner && <Tab value="historico" label="Histórico de etapas" data-cy="tab-history" />}
						</Tabs>
						{tab === "indicacoes" && (
							<PartnerReferrals partner={lead} onNewReferral={() => dialogs.openCreateReferral(lead.id)} />
						)}
						{tab === "atividades" && (
							<div className="space-y-4">
								<ActivityComposer lead={lead} />
								<UpcomingActivities leadId={lead.id} />
								<ActivityTimeline leadId={lead.id} />
							</div>
						)}
						{tab === "trial" && <TrialPanel lead={lead} />}
						{tab === "historico" && <StageHistory leadId={lead.id} />}
					</div>
					<aside className="lg:col-span-4 space-y-4 min-w-0">
						<Tabs
							value={isPartner && sideTab === "proposta" ? "resumo" : sideTab}
							onChange={(_, v: SideTab) => setSideTab(v)}
							aria-label="Dados do lead"
							sx={{ minHeight: 36, "& .MuiTab-root": { minHeight: 36, px: 1.5 } }}
						>
							<Tab value="resumo" label="Resumo" />
							{!isPartner && <Tab value="proposta" label="Proposta" />}
							<Tab value="contato" label="Contato e origem" />
						</Tabs>
						{(sideTab === "resumo" || (isPartner && sideTab === "proposta")) && (
							<>
								<TeamCard lead={lead} />
								{!isPartner && lead.status === "WON" && <PostSaleCard lead={lead} />}
								{isPartner && <AgreementCard partner={lead} />}
								{!isPartner && <OpportunityCard lead={lead} />}
								{!isPartner && <QualificationCard lead={lead} onEdit={() => dialogs.openEditLead(lead)} />}
							</>
						)}
						{sideTab === "proposta" && !isPartner && (
							<>
								<ProposalsCard lead={lead} />
								<ConditionsCard lead={lead} />
							</>
						)}
						{sideTab === "contato" && (
							<>
								<ContactCard lead={lead} onEdit={() => dialogs.openEditLead(lead)} />
								<OriginCard lead={lead} />
							</>
						)}
					</aside>
				</div>
			}
		/>
	);
}
