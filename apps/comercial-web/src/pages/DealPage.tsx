import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageSimple } from "@/components/layout/Page";
import { EmptyState } from "@/components/ui/EmptyState";
import { ContractCard } from "@/features/contracts/ContractCard";
import { ActivityPanel } from "@/features/deals/ActivityPanel";
import { EditClosingDateDialog, WinDialog } from "@/features/deals/ClosingDateDialog";
import { useDealDialogs } from "@/features/deals/DealDialogsProvider";
import { HandoffCard } from "@/features/deals/HandoffCard";
import { PricingFields } from "@/features/deals/PricingFields";
import { ProposalsCard } from "@/features/deals/ProposalsCard";
import { CadenceCard, OriginCard, PlaybookCard, TrialCard } from "@/features/deals/SalesCards";
import {
	SimpleSelect,
	StatusChip,
	TemperatureDot,
	formatMonth,
	fromMonthInput,
	toMonthInput,
	toNumber,
} from "@/features/deals/components";
import {
	CUSTOMER_TYPE_LABELS,
	DECLINE_LABELS,
	STAGE_META,
	STAGE_ORDER,
	TEMPERATURE_META,
} from "@/features/deals/constants";
import { WhatsAppOutreachCard } from "@/features/outreach/WhatsAppOutreachCard";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { usePersistentState } from "@/hooks/usePersistentState";
import {
	type DealInput,
	useDeleteDealMutation,
	useGetDealQuery,
	useGetServicesQuery,
	useGetUsersQuery,
	useMoveDealStageMutation,
	useSetDealStatusMutation,
	useUpdateCompanyMutation,
	useUpdateDealMutation,
} from "@/store/api/endpoints";
import { useRestoreDealMutation } from "@/store/api/growthApi";
import type { DealDetail, DealStage, Pricing } from "@/store/api/types";
import { formatCurrency, formatDateTime, formatShortDate, whatsappLink } from "@/utils/formatters";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import {
	ArrowLeft,
	Building2,
	CircleCheck,
	CirclePause,
	CircleX,
	EllipsisVertical,
	RotateCcw,
	Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

function StagePath({ deal }: { deal: DealDetail }) {
	const notify = useNotify();
	const [move, { isLoading }] = useMoveDealStageMutation();
	const current = STAGE_ORDER.indexOf(deal.stage);
	const open = deal.status === "OPEN";
	const goTo = async (stage: DealStage) => {
		try {
			await move({ id: deal.id, stage }).unwrap();
			notify.success(`Negócio em ${STAGE_META[stage].label}`);
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<div className="flex gap-1 overflow-x-auto scrollbar-none">
			{STAGE_ORDER.map((stage, i) => {
				const meta = STAGE_META[stage];
				const done = i < current;
				const active = i === current;
				return (
					<ButtonBase
						key={stage}
						disabled={!open || active || isLoading}
						onClick={() => goTo(stage)}
						className="flex-1 min-w-[120px] h-9 px-3 text-[13px] font-semibold rounded-md"
						sx={{
							bgcolor: active ? meta.color : done ? `${meta.color}33` : "action.hover",
							color: active ? "#fff" : "text.primary",
							opacity: open ? 1 : 0.6,
						}}
						title={meta.hint}
					>
						{meta.label}
					</ButtonBase>
				);
			})}
		</div>
	);
}

function ValueCard({ deal }: { deal: DealDetail }) {
	const notify = useNotify();
	const [pricing, setPricing] = useState<Pricing>(deal.pricing);
	const [update, { isLoading }] = useUpdateDealMutation();
	useEffect(() => setPricing(deal.pricing), [deal.pricing]);
	const dirty = JSON.stringify(pricing) !== JSON.stringify(deal.pricing);
	return (
		<Paper variant="outlined" className="p-4 space-y-3">
			<div className="flex items-baseline justify-between gap-2">
				<Typography variant="subtitle2" className="font-bold">
					Valor
				</Typography>
				<Typography variant="h6" className="font-bold">
					{formatCurrency(toNumber(deal.amount))}
				</Typography>
			</div>
			<PricingFields
				model={deal.service.pricingModel}
				value={pricing}
				onChange={setPricing}
				scenarios={deal.service.defaultPricing.scenarios}
				showDescription
			/>
			{deal.service.description && (
				<Typography variant="caption" color="text.secondary" component="p">
					{deal.service.description}
				</Typography>
			)}
			{dirty && (
				<div className="flex justify-end gap-2">
					<Button size="small" variant="text" color="inherit" onClick={() => setPricing(deal.pricing)}>
						Desfazer
					</Button>
					<Button
						size="small"
						loading={isLoading}
						onClick={async () => {
							try {
								await update({ id: deal.id, pricing }).unwrap();
								notify.success("Valor atualizado");
							} catch (err) {
								notify.apiError(err);
							}
						}}
					>
						Salvar valor
					</Button>
				</div>
			)}
		</Paper>
	);
}

function InfoCard({ deal }: { deal: DealDetail }) {
	const notify = useNotify();
	const { data: users } = useGetUsersQuery();
	const { data: services } = useGetServicesQuery();
	const [update] = useUpdateDealMutation();
	const [assumptions, setAssumptions] = useState(deal.assumptions ?? "");
	const [source, setSource] = useState(deal.source ?? "");
	useEffect(() => {
		setAssumptions(deal.assumptions ?? "");
		setSource(deal.source ?? "");
	}, [deal.assumptions, deal.source]);

	const save = async (body: DealInput) => {
		try {
			await update({ id: deal.id, ...body }).unwrap();
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<Paper variant="outlined" className="p-4 space-y-3">
			<Typography variant="subtitle2" className="font-bold">
				Dados do negócio
			</Typography>
			<SimpleSelect
				label="Serviço"
				value={String(deal.serviceId)}
				onChange={(v) => v && save({ serviceId: Number(v) })}
				options={(services?.data.services ?? []).map((s) => ({ value: String(s.id), label: `${s.name} (${s.line})` }))}
				helperText="Trocar o serviço recalcula o valor com os campos do novo serviço"
			/>
			<SimpleSelect
				label="Responsável"
				value={deal.ownerId}
				onChange={(v) => save({ ownerId: v })}
				emptyLabel="Sem responsável"
				options={(users?.data ?? []).map((u) => ({ value: u.id, label: u.name }))}
			/>
			<SimpleSelect
				label="Contato principal"
				value={deal.contactId ? String(deal.contactId) : null}
				onChange={(v) => save({ contactId: v ? Number(v) : null })}
				emptyLabel="Nenhum"
				options={deal.company.contacts.map((c) => ({ value: String(c.id), label: c.name }))}
			/>
			<div className="grid grid-cols-2 gap-3">
				<SimpleSelect
					label="Temperatura"
					value={deal.temperature}
					onChange={(v) => save({ temperature: v })}
					emptyLabel="Sem temperatura"
					options={Object.entries(TEMPERATURE_META).map(([value, m]) => ({ value, label: m.label }))}
				/>
				<SimpleSelect
					label="Tipo de cliente"
					value={deal.customerType}
					onChange={(v) => v && save({ customerType: v })}
					options={Object.entries(CUSTOMER_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
				/>
			</div>
			<TextField
				size="small"
				fullWidth
				type="month"
				label="Mês previsto"
				value={toMonthInput(deal.expectedMonth)}
				onChange={(e) => save({ expectedMonth: fromMonthInput(e.target.value) })}
				slotProps={{ inputLabel: { shrink: true } }}
				helperText={deal.expectedMonthChanges ? `Adiado ${deal.expectedMonthChanges} vez(es)` : undefined}
			/>
			<TextField
				size="small"
				fullWidth
				label="Origem"
				placeholder="Indicação, feira, base fria..."
				value={source}
				onChange={(e) => setSource(e.target.value)}
				onBlur={() => source !== (deal.source ?? "") && save({ source: source || null })}
			/>
			<TextField
				size="small"
				fullWidth
				multiline
				minRows={3}
				label="Premissas comerciais"
				value={assumptions}
				onChange={(e) => setAssumptions(e.target.value)}
				onBlur={() => assumptions !== (deal.assumptions ?? "") && save({ assumptions: assumptions || null })}
			/>
		</Paper>
	);
}

function DatesCard({ deal }: { deal: DealDetail }) {
	const notify = useNotify();
	const [update] = useUpdateDealMutation();
	const rows: [string, string | null][] = [
		["Reunião", deal.meetingAt],
		["Envio da proposta", deal.proposalSentAt],
		["Último retorno", deal.lastFollowUpAt],
		["Último contato", deal.lastContactAt],
		["Venda", deal.wonAt],
		["Última mudança de status", deal.lastStatusAt],
	];
	const editable: ["baseReceivedAt" | "kickoffAt", string, string | null][] = [
		["baseReceivedAt", "Base recebida", deal.baseReceivedAt],
		["kickoffAt", "Kickoff", deal.kickoffAt],
	];
	return (
		<Paper variant="outlined" className="p-4 space-y-2">
			<Typography variant="subtitle2" className="font-bold">
				Datas
			</Typography>
			<dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
				{rows.map(([label, value]) => (
					<div key={label} className="contents">
						<dt className="opacity-60">{label}</dt>
						<dd>{value ? formatDateTime(value) : "N/A"}</dd>
					</div>
				))}
			</dl>
			<div className="grid grid-cols-2 gap-3 pt-2">
				{editable.map(([key, label, value]) => (
					<TextField
						key={key}
						size="small"
						type="date"
						label={label}
						value={value ? value.slice(0, 10) : ""}
						onChange={async (e) => {
							try {
								await update({ id: deal.id, [key]: e.target.value || null }).unwrap();
							} catch (err) {
								notify.apiError(err);
							}
						}}
						slotProps={{ inputLabel: { shrink: true } }}
					/>
				))}
			</div>
			<Typography variant="caption" color="text.secondary" component="p">
				Reunião, proposta, FUP, contato e venda são preenchidos sozinhos pelo histórico.
			</Typography>
		</Paper>
	);
}

function CompanyCard({ deal }: { deal: DealDetail }) {
	const notify = useNotify();
	const [updateCompany, { isLoading }] = useUpdateCompanyMutation();
	const [cnpj, setCnpj] = useState("");
	const contact = deal.contact;
	return (
		<Paper variant="outlined" className="p-4 space-y-2">
			<div className="flex items-center justify-between">
				<Typography variant="subtitle2" className="font-bold">
					Empresa e contato
				</Typography>
				<Button size="small" variant="text" component={Link} to={`/empresas/${deal.company.id}`}>
					Abrir empresa
				</Button>
			</div>
			<Typography variant="body2">
				{deal.company.name}
				{deal.company.isFranchisee ? " · franqueado" : ""}
			</Typography>
			{deal.company.cnpj ? (
				<Typography variant="caption" color="text.secondary">
					CNPJ {deal.company.cnpj}
				</Typography>
			) : (
				<div className="flex gap-2">
					<TextField
						size="small"
						fullWidth
						label="CNPJ (obrigatório para a proposta)"
						value={cnpj}
						onChange={(e) => setCnpj(e.target.value)}
					/>
					<Button
						size="small"
						loading={isLoading}
						disabled={!cnpj}
						onClick={async () => {
							try {
								await updateCompany({ id: deal.company.id, cnpj }).unwrap();
								notify.success("CNPJ salvo");
							} catch (err) {
								notify.apiError(err);
							}
						}}
					>
						Salvar
					</Button>
				</div>
			)}
			{contact ? (
				<Box className="rounded-md p-2 text-sm space-y-0.5" sx={{ bgcolor: "action.hover" }}>
					<div className="font-semibold">
						{contact.name}
						{contact.jobTitle ? ` · ${contact.jobTitle}` : ""}
					</div>
					<div>
						{contact.phone ? (
							<a href={whatsappLink(contact.phone)} target="_blank" rel="noreferrer" className="underline">
								{contact.phone}
							</a>
						) : (
							<span className="opacity-60">Sem telefone</span>
						)}
						{contact.email ? ` · ${contact.email}` : ""}
					</div>
					<div className="opacity-70">
						Aniversário:{" "}
						{contact.birthday ? formatShortDate(`${contact.birthday.slice(0, 10)}T12:00:00`) : "não informado"}
					</div>
				</Box>
			) : (
				<Typography variant="body2" color="warning.main">
					Sem contato principal. Cadastre na empresa e escolha em "Dados do negócio".
				</Typography>
			)}
		</Paper>
	);
}

type SideTab = "summary" | "proposal" | "contract" | "company";

export function DealPage() {
	const { id } = useParams();
	const navigate = useNavigate();
	const notify = useNotify();
	const { isManager } = useAuth();
	const [restoreDeal] = useRestoreDealMutation();
	const [winning, setWinning] = useState(false);
	const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
	const [sideTab, setSideTab] = usePersistentState<SideTab>("comercial.deal.side-tab", "summary");
	const [editingClose, setEditingClose] = useState(false);
	const { openDecline, openStandBy } = useDealDialogs();
	const { data, isLoading, isError } = useGetDealQuery(Number(id));
	const [setStatus] = useSetDealStatusMutation();
	const [remove] = useDeleteDealMutation();
	const deal = data?.data;

	if (isLoading) return <LoadingContent />;
	if (isError || !deal)
		return (
			<EmptyState
				title="Negócio não encontrado"
				description="Ele pode ter sido arquivado. Gestores restauram em Negócios › Ver arquivados."
				action={
					<Button component={Link} to="/negocios" variant="outlined">
						Ir para Negócios
					</Button>
				}
			/>
		);

	const { requirements } = deal;
	const win = () => setWinning(true);
	const reopen = async () => {
		try {
			await setStatus({ id: deal.id, status: "OPEN" }).unwrap();
			notify.success("Negócio reaberto");
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<PageSimple
			header={
				<div className="space-y-3">
					<Button
						size="small"
						variant="text"
						color="inherit"
						startIcon={<ArrowLeft size={16} />}
						onClick={() => navigate(-1)}
					>
						Voltar
					</Button>
					<div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
						<div className="min-w-0">
							<div className="flex items-center gap-2 flex-wrap">
								<Building2 size={18} />
								<Typography component="h1" className="text-xl font-bold">
									{deal.company.name}
								</Typography>
								<StatusChip status={deal.status} />
								<TemperatureDot value={deal.temperature} withLabel />
							</div>
							<Typography variant="body2" color="text.secondary">
								{deal.service.name} · {deal.service.line}
								{deal.status === "DECLINED" && deal.declineReason
									? ` · Declinado: ${DECLINE_LABELS[deal.declineReason]}${deal.declineNote ? ` (${deal.declineNote})` : ""}`
									: ""}
								{deal.status === "STAND_BY" && deal.standByUntil
									? ` · retomar em ${formatShortDate(deal.standByUntil)}`
									: ""}
							</Typography>
							<Typography variant="body2" className="flex flex-wrap gap-x-3">
								<span>
									<b>{formatCurrency(toNumber(deal.amount))}</b>
								</span>
								<span>Responsável: {deal.owner?.name ?? "sem responsável"}</span>
								{deal.expectedMonth && deal.status === "OPEN" && (
									<span>Previsto para {formatMonth(deal.expectedMonth)}</span>
								)}
							</Typography>
						</div>
						<div className="flex flex-wrap gap-2">
							{deal.status === "OPEN" ? (
								<>
									<Button color="success" startIcon={<CircleCheck size={16} />} onClick={win}>
										Ganho
									</Button>
									<Button
										variant="outlined"
										color="error"
										startIcon={<CircleX size={16} />}
										onClick={() => openDecline(deal.id)}
									>
										Declinar
									</Button>
								</>
							) : (
								<Button variant="outlined" startIcon={<RotateCcw size={16} />} onClick={reopen}>
									Reabrir
								</Button>
							)}
							{(deal.status === "OPEN" || isManager) && (
								<>
									<IconButton onClick={(e) => setMenuAnchor(e.currentTarget)} aria-label="Mais ações">
										<EllipsisVertical size={20} />
									</IconButton>
									<Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)}>
										{deal.status === "OPEN" && (
											<MenuItem
												onClick={() => {
													setMenuAnchor(null);
													openStandBy(deal.id);
												}}
											>
												<ListItemIcon>
													<CirclePause size={16} />
												</ListItemIcon>
												Colocar em stand by
											</MenuItem>
										)}
										{isManager && (
											<MenuItem
												sx={{ color: "error.main" }}
												onClick={async () => {
													setMenuAnchor(null);
													try {
														await remove(deal.id).unwrap();
														const id = deal.id;
														notify.undoable(`${deal.company.name} arquivado`, async () => {
															await restoreDeal(id).unwrap();
															navigate(`/negocios/${id}`);
														});
														navigate("/funil");
													} catch (err) {
														notify.apiError(err);
													}
												}}
											>
												<ListItemIcon sx={{ color: "inherit" }}>
													<Trash2 size={16} />
												</ListItemIcon>
												Arquivar
											</MenuItem>
										)}
									</Menu>
								</>
							)}
						</div>
					</div>
					{winning && (
						<WinDialog
							dealId={deal.id}
							subtitle={`${deal.company.name} · ${deal.service.name} · ${formatCurrency(toNumber(deal.amount))}`}
							onClose={() => setWinning(false)}
							defaults={{
								successFee:
									((Number((deal.pricing as Pricing).baseValue) || 0) *
										(Number((deal.pricing as Pricing).feePercent) || 0)) /
									100,
								conditions: deal.proposals[0]?.conditions ?? null,
							}}
						/>
					)}
					{editingClose && (
						<EditClosingDateDialog
							dealId={deal.id}
							current={deal.wonAt ?? deal.closedAt}
							onClose={() => setEditingClose(false)}
						/>
					)}
					{(deal.status === "WON" || deal.status === "DECLINED") && (deal.wonAt || deal.closedAt) && (
						<Typography variant="body2" color="text.secondary" className="flex items-center gap-1 flex-wrap">
							{deal.status === "WON" ? "Ganho" : "Declinado"} em <b>{formatShortDate(deal.wonAt ?? deal.closedAt)}</b>
							{isManager && (
								<Button size="small" onClick={() => setEditingClose(true)}>
									Corrigir data
								</Button>
							)}
						</Typography>
					)}
					{deal.archivedAt && (
						<Alert
							severity="warning"
							action={
								isManager && (
									<Button color="inherit" size="small" onClick={() => restoreDeal(deal.id)}>
										Restaurar
									</Button>
								)
							}
						>
							Negócio arquivado em {formatShortDate(deal.archivedAt)}. Ele não aparece no funil nem nos painéis.
						</Alert>
					)}
					<StagePath deal={deal} />
					{deal.status === "OPEN" && requirements.nextStage && requirements.missingForNext.length > 0 && (
						<Alert severity="info">
							Para ir para <b>{STAGE_META[requirements.nextStage].label}</b>, falta:{" "}
							{requirements.missingForNext.join(", ")}.
						</Alert>
					)}
				</div>
			}
			content={
				<div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
					<div className="lg:col-span-2">
						<ActivityPanel deal={deal} />
					</div>
					<div className="space-y-4 min-w-0">
						<Tabs
							value={sideTab}
							onChange={(_e, v: SideTab) => setSideTab(v)}
							variant="scrollable"
							allowScrollButtonsMobile
							sx={{ minHeight: 36, "& .MuiTab-root": { minHeight: 36, px: 1.5 } }}
						>
							<Tab value="summary" label="Resumo" />
							<Tab value="proposal" label={`Proposta${deal.proposals.length ? ` (${deal.proposals.length})` : ""}`} />
							<Tab value="contract" label="Contrato" />
							<Tab value="company" label="Empresa" />
						</Tabs>
						{sideTab === "summary" && (
							<>
								<HandoffCard deal={deal} />
								<ValueCard deal={deal} />
								<TrialCard deal={deal} />
								<CadenceCard deal={deal} />
								<InfoCard deal={deal} />
								<DatesCard deal={deal} />
							</>
						)}
						{sideTab === "proposal" && (
							<>
								<ProposalsCard deal={deal} />
								<PlaybookCard deal={deal} />
							</>
						)}
						{sideTab === "contract" && <ContractCard deal={deal} />}
						{sideTab === "company" && (
							<>
								<CompanyCard deal={deal} />
								<WhatsAppOutreachCard
									kind="deals"
									id={deal.id}
									dealId={deal.id}
									research={deal.company.aiResearch}
									researchAt={deal.company.aiResearchAt}
									message={deal.aiMessage}
									messageAt={deal.aiMessageAt}
									contacts={deal.company.contacts}
									defaultContactId={deal.contactId}
								/>
								<OriginCard deal={deal} />
							</>
						)}
					</div>
				</div>
			}
		/>
	);
}
