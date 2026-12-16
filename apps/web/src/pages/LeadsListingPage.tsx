import { PageActions, PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { EmptyState } from "@/components/ui/EmptyState";
import { StageChip } from "@/components/ui/StageChip";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { BulkActionsBar } from "@/features/leads/components/BulkActionsBar";
import { ChannelIcon } from "@/features/leads/components/ChannelIcon";
import { NextActivityLabel } from "@/features/leads/components/NextActivityLabel";
import { CampaignsDialog } from "@/features/leads/components/dialogs/CampaignsDialog";
import { useLeadDialogs } from "@/features/leads/components/dialogs/LeadDialogsProvider";
import { CHANNEL_META, STAGE_META, STAGE_ORDER } from "@/features/leads/constants";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { usePersistentState } from "@/hooks/usePersistentState";
import type { Lead, LeadChannel, LeadStage, LeadStatus } from "@/store/api/@types/lead.types";
import { useGetCampaignsQuery, useGetLeadsQuery, useGetUsersQuery } from "@/store/api/hooks";
import { useAppSelector } from "@/store/hooks";
import { formatCurrency, formatShortDate } from "@/utils/formatters";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Popover from "@mui/material/Popover";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import useMediaQuery from "@mui/material/useMediaQuery";
import {
	ChevronDown,
	Download,
	EllipsisVertical,
	Eye,
	Megaphone,
	Plus,
	Rows3,
	Search,
	SlidersHorizontal,
} from "lucide-react";
import {
	type MRT_ColumnDef,
	type MRT_PaginationState,
	type MRT_RowSelectionState,
	type MRT_SortingState,
	MaterialReactTable,
	useMaterialReactTable,
} from "material-react-table";
import { MRT_Localization_PT_BR } from "material-react-table/locales/pt-BR";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";

const MORE_TABS: { value: "NURTURING" | "ALL" | "ARCHIVED"; label: string }[] = [
	{ value: "NURTURING", label: "Em nutrição" },
	{ value: "ALL", label: "Todos" },
	{ value: "ARCHIVED", label: "Arquivados" },
];

type ListFilters = {
	/** ARCHIVED: aba dos arquivados (todas as situações) */
	status: LeadStatus | "ALL" | "ARCHIVED";
	stage: LeadStage | "";
	ownerId: string;
	scope: "all" | "mine";
	channel: LeadChannel | "";
	campaignId?: string;
};

/** Colunas escondidas no celular. */
const PHONE_HIDDEN = ["id", "owner", "channel", "createdAt", "wonAt", "lostAt", "resumeAt"];

export function LeadsListingPage() {
	const navigate = useNavigate();
	const [searchParams, setSearchParams] = useSearchParams();
	const { openCreateLead } = useLeadDialogs();
	const { data: users } = useGetUsersQuery();
	const { data: campaigns } = useGetCampaignsQuery();
	const { isManager } = useAuth();
	const [isCampaignsOpen, setIsCampaignsOpen] = useState(false);
	const [actionsAnchor, setActionsAnchor] = useState<HTMLElement | null>(null);
	const [filtersAnchor, setFiltersAnchor] = useState<HTMLElement | null>(null);
	const [moreAnchor, setMoreAnchor] = useState<HTMLElement | null>(null);
	const [filters, setFilters] = usePersistentState<ListFilters>("leadListFilters", {
		status: "OPEN",
		stage: "",
		ownerId: "",
		scope: "all",
		channel: "",
	});
	const [search, setSearch] = useState("");
	const deferredSearch = useDeferredValue(search.trim());
	const [pagination, setPagination] = useState<MRT_PaginationState>({ pageIndex: 0, pageSize: 25 });
	const [sorting, setSorting] = useState<MRT_SortingState>([{ id: "createdAt", desc: true }]);
	const [rowSelection, setRowSelection] = useState<MRT_RowSelectionState>({});
	const selectedIds = useMemo(
		() =>
			Object.entries(rowSelection)
				.filter(([, selected]) => selected)
				.map(([id]) => Number(id)),
		[rowSelection],
	);

	// Lista exata vinda de um número do Início (?ids=1,2,3&titulo=...): ignora abas e filtros
	const drillIds = searchParams.get("ids");
	const drillTitle = searchParams.get("titulo");
	const drill = drillIds && /^\d+(,\d+)*$/.test(drillIds) ? drillIds : null;
	const clearDrill = () => {
		searchParams.delete("ids");
		searchParams.delete("titulo");
		setSearchParams(searchParams, { replace: true });
		setPagination((p) => ({ ...p, pageIndex: 0 }));
	};

	const isArchived = !drill && filters.status === "ARCHIVED";
	const listParams = {
		status: drill || isArchived ? ("ALL" as const) : (filters.status as LeadStatus | "ALL"),
		kind: drill ? ("ALL" as const) : undefined,
		archived: isArchived || undefined,
		ids: drill ?? undefined,
		stage: (!drill && filters.stage) || undefined,
		ownerId: (!drill && filters.ownerId) || undefined,
		channel: (!drill && filters.channel) || undefined,
		campaignId: !drill && filters.campaignId ? Number(filters.campaignId) : undefined,
		mine: !drill && filters.scope === "mine",
		search: deferredSearch || undefined,
		orderByColumn: sorting[0]?.id ?? "createdAt",
		orderByAsc: sorting[0] ? !sorting[0].desc : false,
	};
	const { data, isLoading, isFetching } = useGetLeadsQuery({
		...listParams,
		skip: pagination.pageIndex * pagination.pageSize,
		take: pagination.pageSize,
	});

	// Exporta exatamente a lista filtrada (sem paginação) em planilha
	const token = useAppSelector((state) => state.auth.token);
	const notify = useNotify();
	const [isExporting, setIsExporting] = useState(false);
	const exportCsv = async () => {
		setIsExporting(true);
		try {
			const { mine, archived, orderByAsc, ...rest } = listParams;
			const query = new URLSearchParams(
				Object.entries({
					...rest,
					mine: mine ? "true" : undefined,
					archived: archived ? "true" : undefined,
					orderByAsc: String(orderByAsc),
				})
					.filter(([, v]) => v !== undefined && v !== null && v !== "")
					.map(([k, v]) => [k, String(v)]),
			);
			const response = await fetch(`${import.meta.env.VITE_API_URL ?? ""}/api/leads/export?${query}`, {
				headers: token ? { authorization: `Bearer ${token}` } : {},
			});
			if (!response.ok) throw new Error("export");
			const url = URL.createObjectURL(await response.blob());
			const link = document.createElement("a");
			link.href = url;
			link.download = `leads-${new Date().toISOString().slice(0, 10)}.csv`;
			link.click();
			URL.revokeObjectURL(url);
		} catch {
			notify.apiError(null, "Não foi possível exportar a lista");
		} finally {
			setIsExporting(false);
		}
	};

	const isWon = filters.status === "WON";
	const isLost = filters.status === "LOST";
	const isNurturing = filters.status === "NURTURING";

	// No celular, só empresa, etapa, valor e a coluna da aba (próximo passo, motivo ou plano)
	const isPhone = useMediaQuery("(max-width:599.95px)");
	const columnVisibility = useMemo(() => {
		const hidden: Record<string, boolean> = {};
		if (isPhone) for (const id of PHONE_HIDDEN) hidden[id] = false;
		return hidden;
	}, [isPhone]);
	const columns = useMemo<MRT_ColumnDef<Lead>[]>(
		() => [
			{
				accessorKey: "companyName",
				header: "Empresa e contato",
				size: 280,
				Cell: ({ row }) => (
					<div className="min-w-0">
						<div className="font-semibold truncate">{row.original.companyName ?? row.original.name}</div>
						<div className="text-sm opacity-60 truncate">
							{[row.original.name, row.original.email].filter(Boolean).join(" · ")}
						</div>
					</div>
				),
			},
			{
				id: "stage",
				header: "Etapa",
				enableSorting: false,
				size: 170,
				Cell: ({ row }) => <StageChip stage={row.original.stage} status={row.original.status} />,
			},
			{
				id: "owner",
				header: isWon ? "Fechado por" : "Responsável",
				enableSorting: false,
				size: 190,
				Cell: ({ row }) => {
					const person = isWon ? row.original.closedBy : row.original.owner;
					return (
						<div className="flex items-center gap-2">
							<UserAvatar user={person} size={24} tooltip={false} />
							<span className={`truncate ${isWon ? "font-semibold" : ""}`}>
								{person?.name ?? (isWon ? "Não registrado" : "Sem responsável")}
							</span>
						</div>
					);
				},
			},
			{
				accessorKey: "estimatedValue",
				header: "Valor/mês",
				size: 120,
				Cell: ({ row }) => <span className="tabular-nums">{formatCurrency(row.original.estimatedValue)}</span>,
			},
			...(isWon
				? [
						{
							accessorKey: "wonAt",
							header: "Fechado em",
							size: 130,
							Cell: ({ row }) => formatShortDate(row.original.wonAt),
						} satisfies MRT_ColumnDef<Lead>,
						{
							id: "plan",
							header: "Plano",
							enableSorting: false,
							size: 140,
							Cell: ({ row }) =>
								row.original.plan
									? `${row.original.plan}${row.original.billingCycle === "ANNUAL" ? " anual" : row.original.billingCycle ? " mensal" : ""}`
									: "Sem plano",
						} satisfies MRT_ColumnDef<Lead>,
					]
				: isLost
					? [
							{
								id: "lostReason",
								header: "Motivo",
								enableSorting: false,
								size: 170,
								Cell: ({ row }) =>
									row.original.lostReason ? (
										<div className="min-w-0">
											<div className="truncate">{row.original.lostReason}</div>
											{row.original.lostDetail && (
												<div className="text-sm opacity-60 truncate" title={row.original.lostDetail}>
													{row.original.lostDetail}
												</div>
											)}
										</div>
									) : (
										<span className="opacity-60">Sem motivo</span>
									),
							} satisfies MRT_ColumnDef<Lead>,
							{
								accessorKey: "lostAt",
								header: "Perdido em",
								size: 130,
								Cell: ({ row }) => formatShortDate(row.original.lostAt),
							} satisfies MRT_ColumnDef<Lead>,
						]
					: isNurturing
						? [
								{
									id: "resumeAt",
									header: "Retomar em",
									enableSorting: false,
									size: 130,
									Cell: ({ row }) => formatShortDate(row.original.resumeAt),
								} satisfies MRT_ColumnDef<Lead>,
							]
						: [
								{
									id: "next",
									header: "Próximo passo",
									enableSorting: false,
									size: 170,
									Cell: ({ row }) =>
										row.original.status === "OPEN" ? (
											<NextActivityLabel activity={row.original.nextActivity} />
										) : (
											<span className="opacity-60">-</span>
										),
								} satisfies MRT_ColumnDef<Lead>,
							]),
			{
				id: "channel",
				header: "Canal",
				enableSorting: false,
				size: 140,
				Cell: ({ row }) => (
					<span className="inline-flex items-center gap-1.5">
						<ChannelIcon channel={row.original.channel} />
						{CHANNEL_META[row.original.channel].short}
					</span>
				),
			},
			{
				accessorKey: "createdAt",
				header: "Criado em",
				size: 120,
				Cell: ({ row }) => formatShortDate(row.original.createdAt),
			},
		],
		[isWon, isLost, isNurturing],
	);

	const table = useMaterialReactTable({
		columns,
		data: data?.data ?? [],
		localization: MRT_Localization_PT_BR,
		manualPagination: true,
		manualSorting: true,
		rowCount: data?.count ?? 0,
		state: { pagination, sorting, rowSelection, isLoading, showProgressBars: isFetching, columnVisibility },
		getRowId: (row) => String(row.id),
		enableRowSelection: true,
		onRowSelectionChange: setRowSelection,
		onPaginationChange: setPagination,
		onSortingChange: setSorting,
		enableTopToolbar: false,
		enableColumnActions: false,
		enableColumnFilters: false,
		enableGlobalFilter: false,
		enableDensityToggle: false,
		enableFullScreenToggle: false,
		enableStickyHeader: true,
		enableRowActions: true,
		positionActionsColumn: "last",
		layoutMode: "grid",
		muiPaginationProps: { rowsPerPageOptions: [10, 25, 50, 100] },
		muiTablePaperProps: {
			elevation: 0,
			sx: { borderRadius: 3, border: 1, borderColor: "divider", overflow: "hidden" },
		},
		muiTableContainerProps: { sx: { maxHeight: "calc(100vh - 300px)" } },
		muiTableHeadCellProps: { sx: { fontWeight: 600, fontSize: 12 } },
		muiTableBodyRowProps: ({ row }) => ({
			onClick: () => navigate(`/leads/${row.original.id}`),
			sx: { cursor: "pointer" },
		}),
		renderRowActionMenuItems: ({ row, closeMenu }) => [
			<MenuItem
				key="view"
				dense
				className="flex items-center gap-3"
				onClick={() => {
					closeMenu();
					navigate(`/leads/${row.original.id}`);
				}}
				data-cy={`lead-action-view-${row.original.id}`}
			>
				<ListItemIcon className="min-w-0">
					<Eye size={18} strokeWidth={1.5} />
				</ListItemIcon>
				<ListItemText primary="Abrir" />
			</MenuItem>,
		],
		renderEmptyRowsFallback: () => (
			<EmptyState
				title="Nenhum lead encontrado"
				description="Tente outra busca ou limpe os filtros."
				action={
					<Button
						variant="outlined"
						onClick={() => {
							setSearch("");
							update({ channel: "", campaignId: "", stage: "", ownerId: "" });
						}}
					>
						Limpar filtros
					</Button>
				}
			/>
		),
	});

	const activeFilters = [
		filters.channel,
		filters.campaignId,
		filters.stage,
		filters.scope === "all" && filters.ownerId,
	].filter(Boolean).length;
	const update = (patch: Partial<ListFilters>) => {
		setFilters({ ...filters, ...patch });
		setPagination((p) => ({ ...p, pageIndex: 0 }));
	};

	/** Ao trocar de aba, ordena pelo que importa nela: data de fechamento, de perda ou de criação. */
	const changeStatus = (status: ListFilters["status"]) => {
		update({ status });
		setSorting([{ id: status === "WON" ? "wonAt" : status === "LOST" ? "lostAt" : "createdAt", desc: true }]);
	};

	// Link direto para uma aba (ex.: /leads?status=WON, vindo do Início)
	useEffect(() => {
		const status = searchParams.get("status") as ListFilters["status"] | null;
		if (status && ["OPEN", "WON", "LOST", "NURTURING", "ALL", "ARCHIVED"].includes(status)) {
			changeStatus(status);
			searchParams.delete("status");
			setSearchParams(searchParams, { replace: true });
		}
	});

	return (
		<PageSimple
			header={
				<div className="space-y-4">
					<PageHeader>
						<PageTitle
							title="Leads"
							icon={<Rows3 strokeWidth={1.5} size={16} />}
							subInfo={`${data?.count ?? 0} registros`}
						/>
						<PageActions>
							<IconButton
								onClick={(e) => setActionsAnchor(e.currentTarget)}
								aria-label="Mais ações"
								data-cy="leads-more-actions"
							>
								<EllipsisVertical size={20} strokeWidth={1.5} />
							</IconButton>
							<Menu anchorEl={actionsAnchor} open={!!actionsAnchor} onClose={() => setActionsAnchor(null)}>
								{isManager && (
									<MenuItem
										onClick={() => {
											setActionsAnchor(null);
											setIsCampaignsOpen(true);
										}}
										data-cy="open-campaigns"
									>
										<ListItemIcon>
											<Megaphone size={16} strokeWidth={1.5} />
										</ListItemIcon>
										Campanhas
									</MenuItem>
								)}
								<MenuItem
									disabled={isExporting}
									onClick={() => {
										setActionsAnchor(null);
										exportCsv();
									}}
									data-cy="export-leads"
								>
									<ListItemIcon>
										<Download size={16} strokeWidth={1.5} />
									</ListItemIcon>
									Exportar CSV
								</MenuItem>
							</Menu>
							<Button
								startIcon={<Plus size={16} strokeWidth={2} />}
								onClick={openCreateLead}
								sx={{ display: { lg: "none" } }}
							>
								Novo lead
							</Button>
						</PageActions>
					</PageHeader>
					{drill && (
						<Alert
							severity="info"
							variant="outlined"
							action={
								<Button color="inherit" size="small" onClick={clearDrill}>
									Ver lista completa
								</Button>
							}
						>
							{drillTitle ?? "Leads selecionados no Início"} · {data?.count ?? drill.split(",").length}{" "}
							{(data?.count ?? 0) === 1 ? "lead" : "leads"}
						</Alert>
					)}
					<Tabs
						value={MORE_TABS.some((t) => t.value === filters.status) ? "MORE" : filters.status}
						onChange={(_, v) => v !== "MORE" && changeStatus(v)}
						aria-label="Status dos leads"
						sx={drill ? { display: "none" } : undefined}
					>
						<Tab value="OPEN" label="Em aberto" data-cy="tab-leads-open" />
						<Tab value="WON" label="Ganhos" data-cy="tab-leads-won" />
						<Tab value="LOST" label="Perdidos" data-cy="tab-leads-lost" />
						<Tab
							value="MORE"
							label={
								<span className="inline-flex items-center gap-1">
									{MORE_TABS.find((t) => t.value === filters.status)?.label ?? "Mais"}
									<ChevronDown size={14} />
								</span>
							}
							onClick={(e) => setMoreAnchor(e.currentTarget)}
							data-cy="tab-leads-more"
						/>
					</Tabs>
					<Menu anchorEl={moreAnchor} open={!!moreAnchor} onClose={() => setMoreAnchor(null)}>
						{MORE_TABS.filter((t) => t.value !== "ARCHIVED" || isManager).map((t) => (
							<MenuItem
								key={t.value}
								selected={filters.status === t.value}
								onClick={() => {
									setMoreAnchor(null);
									changeStatus(t.value);
								}}
							>
								{t.label}
							</MenuItem>
						))}
					</Menu>
					<div className={`${drill ? "hidden" : "flex"} flex-wrap gap-2 items-center`}>
						<TextField
							size="small"
							placeholder="Buscar por nome, empresa, e-mail ou telefone"
							value={search}
							onChange={(e) => {
								setSearch(e.target.value);
								setPagination((p) => ({ ...p, pageIndex: 0 }));
							}}
							sx={{ width: 320 }}
							fullWidth={false}
							slotProps={{
								input: {
									startAdornment: (
										<InputAdornment position="start">
											<Search size={16} strokeWidth={1.5} />
										</InputAdornment>
									),
								},
							}}
						/>
						<ToggleButtonGroup
							exclusive
							size="small"
							value={filters.scope}
							onChange={(_, v) => v && update({ scope: v })}
							sx={{ "& .MuiToggleButton-root": { height: 36, px: 1.75, textTransform: "none", fontWeight: 600 } }}
						>
							<ToggleButton value="all">Todos</ToggleButton>
							<ToggleButton value="mine">Meus leads</ToggleButton>
						</ToggleButtonGroup>
						<Button
							variant={activeFilters ? "contained" : "outlined"}
							color={activeFilters ? "primary" : "inherit"}
							startIcon={<SlidersHorizontal size={16} strokeWidth={1.5} />}
							onClick={(e) => setFiltersAnchor(e.currentTarget)}
							sx={{ height: 36 }}
						>
							Filtros{activeFilters ? ` (${activeFilters})` : ""}
						</Button>
						<Popover
							open={!!filtersAnchor}
							anchorEl={filtersAnchor}
							onClose={() => setFiltersAnchor(null)}
							anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
						>
							<div className="p-4 grid gap-3 w-72">
								<TextField
									select
									size="small"
									label="Canal"
									value={filters.channel}
									onChange={(e) => update({ channel: e.target.value as LeadChannel | "" })}
									fullWidth
								>
									<MenuItem value="">Todos</MenuItem>
									{Object.entries(CHANNEL_META).map(([k, m]) => (
										<MenuItem key={k} value={k}>
											{m.short}
										</MenuItem>
									))}
								</TextField>
								<TextField
									select
									size="small"
									label="Campanha"
									value={filters.campaignId ?? ""}
									onChange={(e) => update({ campaignId: e.target.value })}
									fullWidth
								>
									<MenuItem value="">Todas</MenuItem>
									{(campaigns?.data ?? []).map((c) => (
										<MenuItem key={c.id} value={String(c.id)}>
											{c.name}
										</MenuItem>
									))}
								</TextField>
								<TextField
									select
									size="small"
									label="Etapa"
									value={filters.stage}
									onChange={(e) => update({ stage: e.target.value as LeadStage | "" })}
									fullWidth
								>
									<MenuItem value="">Todas</MenuItem>
									{STAGE_ORDER.map((s) => (
										<MenuItem key={s} value={s}>
											{STAGE_META[s].label}
										</MenuItem>
									))}
								</TextField>
								<TextField
									select
									size="small"
									label="Responsável"
									value={filters.ownerId}
									onChange={(e) => update({ ownerId: e.target.value })}
									fullWidth
									disabled={filters.scope === "mine"}
								>
									<MenuItem value="">Todos</MenuItem>
									<MenuItem value="none">Sem responsável</MenuItem>
									{(users?.data ?? []).map((u) => (
										<MenuItem key={u.id} value={u.id}>
											{u.name}
										</MenuItem>
									))}
								</TextField>
								{activeFilters > 0 && (
									<Button size="small" onClick={() => update({ channel: "", campaignId: "", stage: "", ownerId: "" })}>
										Limpar filtros
									</Button>
								)}
							</div>
						</Popover>
					</div>
				</div>
			}
			content={
				<div className="space-y-3">
					<BulkActionsBar ids={selectedIds} onDone={() => setRowSelection({})} />
					<MaterialReactTable table={table} />
					<CampaignsDialog open={isCampaignsOpen} onClose={() => setIsCampaignsOpen(false)} />
				</div>
			}
		/>
	);
}
