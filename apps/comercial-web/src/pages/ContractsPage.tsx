import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { InfoTip } from "@/components/ui/InfoTip";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { ContractDialog } from "@/features/contracts/ContractDialog";
import { CONTRACT_STAGE_META, CONTRACT_STAGE_ORDER, FAROL_META } from "@/features/contracts/constants";
import { SimpleSelect } from "@/features/deals/components";
import { useNotify } from "@/hooks/useNotify";
import { usePersistentState } from "@/hooks/usePersistentState";
import { type ContractFilters, useGetContractsQuery, useUpdateContractMutation } from "@/store/api/contractsApi";
import { useGetUsersQuery } from "@/store/api/endpoints";
import type { Contract, ContractStage } from "@/store/api/types";
import {
	DndContext,
	type DragEndEvent,
	DragOverlay,
	type DragStartEvent,
	KeyboardSensor,
	PointerSensor,
	useDraggable,
	useDroppable,
	useSensor,
	useSensors,
} from "@dnd-kit/core";
import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { FileSignature } from "lucide-react";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";

/** Em andamento: a esteira. Pendências: atrasados e assinados que faltam no LocX RE. Assinados: o histórico. */
type ContractView = "progress" | "pending" | "closed";

function ContractCardView({ contract, overlay, dimmed }: { contract: Contract; overlay?: boolean; dimmed?: boolean }) {
	const farol = FAROL_META[contract.farol];
	return (
		<Box
			className="rounded-lg border p-3 space-y-1.5 cursor-pointer select-none"
			sx={{
				bgcolor: "background.paper",
				opacity: dimmed ? 0.4 : 1,
				boxShadow: overlay ? 6 : 0,
				borderLeft: `4px solid ${farol.color}`,
				"&:hover": { borderColor: "primary.main" },
			}}
		>
			<div className="flex items-start justify-between gap-2">
				<div className="min-w-0">
					<Typography variant="body2" className="font-semibold leading-snug line-clamp-2 break-words">
						{contract.company.name}
					</Typography>
					<Typography variant="caption" color="text.secondary" component="div" className="line-clamp-2 break-words">
						{contract.documentType}
						{contract.solution ? ` · ${contract.solution}` : ""}
					</Typography>
				</div>
				<UserAvatar user={contract.owner} size={22} />
			</div>
			{contract.statusDetail && (
				<Typography variant="caption" component="div" className="line-clamp-2 break-words">
					{contract.statusDetail}
				</Typography>
			)}
			<div className="flex items-center justify-between gap-2">
				<Typography variant="caption" sx={{ color: farol.color, fontWeight: 600 }}>
					{contract.farol === "CLOSED"
						? farol.label
						: `${farol.label}: ${contract.daysInStage} ${contract.daysInStage === 1 ? "dia" : "dias"} na etapa`}
				</Typography>
				<Typography variant="caption" color={contract.registeredInLocxRe ? "success.main" : "text.disabled"}>
					{contract.registeredInLocxRe ? "No LocX RE" : contract.stage === "SIGNED" ? "Falta LocX RE" : ""}
				</Typography>
			</div>
		</Box>
	);
}

function DraggableContract({ contract, onOpen }: { contract: Contract; onOpen: (id: number) => void }) {
	const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: contract.id, data: { contract } });
	return (
		<div ref={setNodeRef} {...attributes} {...listeners} onClick={() => onOpen(contract.id)}>
			<ContractCardView contract={contract} dimmed={isDragging} />
		</div>
	);
}

function Column({
	stage,
	contracts,
	onOpen,
}: { stage: ContractStage; contracts: Contract[]; onOpen: (id: number) => void }) {
	const { setNodeRef, isOver } = useDroppable({ id: stage });
	const meta = CONTRACT_STAGE_META[stage];
	const late = contracts.filter((c) => c.farol === "LATE").length;
	return (
		<Box
			ref={setNodeRef}
			data-contract-column={stage}
			className="flex flex-col shrink-0 snap-start w-[82vw] max-w-80 sm:w-72 lg:w-auto lg:max-w-none lg:flex-1 lg:basis-0 lg:min-w-[220px] rounded-xl p-2 gap-2"
			sx={{ bgcolor: isOver ? "action.selected" : "surface.column", borderTop: `3px solid ${meta.color}` }}
		>
			<div className="flex items-center justify-between px-1 pt-1 gap-2">
				<div className="flex items-center gap-1.5 min-w-0">
					<Typography variant="subtitle2" className="font-bold leading-tight break-words">
						{meta.label}
					</Typography>
					<InfoTip title={meta.hint} />
				</div>
				<Typography variant="caption" color={late ? "error" : "text.secondary"} className="shrink-0">
					{contracts.length}
					{late ? ` · ${late} atrasado(s)` : ""}
				</Typography>
			</div>
			<div className="flex flex-col gap-2 overflow-y-auto scrollbar-thin" style={{ maxHeight: "calc(100vh - 230px)" }}>
				{contracts.map((c) => (
					<DraggableContract key={c.id} contract={c} onOpen={onOpen} />
				))}
				{contracts.length === 0 && (
					<Typography variant="caption" color="text.disabled" className="text-center py-6">
						Nenhum contrato
					</Typography>
				)}
			</div>
		</Box>
	);
}

/** Esteira de contratos e assinaturas (M9 / T19), com dias parado e farol de prioridade. */
export function ContractsPage() {
	const notify = useNotify();
	const [params, setParams] = useSearchParams();
	const openId = Number(params.get("id")) || null;
	const setOpenId = (id: number | null) => setParams(id ? { id: String(id) } : {});
	const [filters, setFilters] = usePersistentState<ContractFilters>("contractFilters", {});
	const [view, setView] = usePersistentState<ContractView>("contractView", "progress");
	const { data: users } = useGetUsersQuery();
	const { search, ownerId, mine } = filters;
	const { data, isLoading } = useGetContractsQuery({ search, ownerId, mine });
	const [update] = useUpdateContractMutation();
	const [active, setActive] = useState<Contract | null>(null);
	const sensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
		useSensor(KeyboardSensor),
	);
	const all = data?.data ?? [];
	const isPending = (c: Contract) => c.farol === "LATE" || (c.stage === "SIGNED" && !c.registeredInLocxRe);
	const contracts = view === "pending" ? all.filter(isPending) : all;
	const showClosed = view === "closed";
	const stages =
		view === "closed"
			? (["SIGNED", "DECLINED"] as ContractStage[])
			: CONTRACT_STAGE_ORDER.filter((s) => s !== "DECLINED" && (view === "pending" || s !== "SIGNED"));
	const byStage = useMemo(() => {
		const map = Object.fromEntries(stages.map((s) => [s, [] as Contract[]])) as Record<ContractStage, Contract[]>;
		for (const c of contracts) map[c.stage]?.push(c);
		// Assinados: os mais recentes primeiro e no máximo 30, para a coluna não crescer sem fim
		if (map.SIGNED)
			map.SIGNED = map.SIGNED.sort((a, b) => b.stageChangedAt.localeCompare(a.stageChangedAt)).slice(
				0,
				showClosed ? 200 : 30,
			);
		return map;
	}, [contracts, stages, showClosed]);
	const inProgress = all.filter((c) => c.farol !== "CLOSED");
	const late = inProgress.filter((c) => c.farol === "LATE").length;
	const pendingCount = all.filter(isPending).length;

	const handleDragEnd = async (event: DragEndEvent) => {
		setActive(null);
		const contract = event.active.data.current?.contract as Contract | undefined;
		const stage = event.over?.id as ContractStage | undefined;
		if (!contract || !stage || contract.stage === stage) return;
		try {
			await update({ id: contract.id, stage }).unwrap();
			notify.success(`${contract.company.name}: ${CONTRACT_STAGE_META[stage].label}`);
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<PageSimple
			fluid
			header={
				<div className="space-y-3">
					<PageHeader>
						<PageTitle
							title="Contratos"
							icon={<FileSignature size={18} />}
							subInfo={`${inProgress.length} em andamento${late ? ` · ${late} atrasado(s)` : ""}`}
						/>
					</PageHeader>
					<Tabs value={view} onChange={(_e, v: ContractView) => setView(v)}>
						<Tab value="progress" label="Em andamento" />
						<Tab value="pending" label={`Pendências${pendingCount ? ` (${pendingCount})` : ""}`} />
						<Tab value="closed" label="Assinados e declinados" />
					</Tabs>
					<div className="flex flex-wrap items-center gap-2">
						<TextField
							size="small"
							placeholder="Empresa ou CNPJ"
							value={filters.search ?? ""}
							onChange={(e) => setFilters({ ...filters, search: e.target.value })}
							className="w-60"
						/>
						<SimpleSelect
							label="Contato comercial"
							value={filters.ownerId}
							onChange={(v) => setFilters({ ...filters, ownerId: v ?? undefined })}
							options={(users?.data ?? []).map((u) => ({ value: u.id, label: u.name }))}
							emptyLabel="Todos"
							className="w-56"
							fullWidth={false}
						/>
						<ToggleButtonGroup
							exclusive
							size="small"
							value={filters.mine ? "mine" : "all"}
							onChange={(_e, v) => v && setFilters({ ...filters, mine: v === "mine" || undefined })}
							aria-label="De quem"
							sx={{ "& .MuiToggleButton-root": { textTransform: "none", px: 1.5 } }}
						>
							<ToggleButton value="mine">Meus</ToggleButton>
							<ToggleButton value="all">Todos</ToggleButton>
						</ToggleButtonGroup>
					</div>
				</div>
			}
			content={
				isLoading ? (
					<LoadingContent />
				) : (
					<DndContext
						sensors={sensors}
						onDragStart={(e: DragStartEvent) => setActive(e.active.data.current?.contract ?? null)}
						onDragEnd={handleDragEnd}
					>
						<div className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-px-4 lg:snap-none pb-4 -mx-4 px-4 lg:mx-0 lg:px-0 scrollbar-thin">
							{stages.map((stage) => (
								<Column key={stage} stage={stage} contracts={byStage[stage] ?? []} onOpen={setOpenId} />
							))}
						</div>
						<DragOverlay>{active && <ContractCardView contract={active} overlay />}</DragOverlay>
						<ContractDialog id={openId} onClose={() => setOpenId(null)} />
					</DndContext>
				)
			}
		/>
	);
}
