import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageTitle } from "@/components/layout/Page";
import { InfoTip } from "@/components/ui/InfoTip";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { useDealDialogs } from "@/features/deals/DealDialogsProvider";
import { DealFilterBar, useDealFilters } from "@/features/deals/DealFilterBar";
import { TemperatureDot, formatMonth, toNumber } from "@/features/deals/components";
import { STAGE_META, STAGE_ORDER } from "@/features/deals/constants";
import { useNotify } from "@/hooks/useNotify";
import { useGetDealsQuery, useMoveDealStageMutation } from "@/store/api/endpoints";
import type { DealListItem, DealStage } from "@/store/api/types";
import { daysSince, formatCompactCurrency, formatCurrency, formatRelativeDay } from "@/utils/formatters";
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
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import { AlarmClock, KanbanSquare, Paperclip, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router";

function DraggableDealCard({ deal }: { deal: DealListItem }) {
	const navigate = useNavigate();
	const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
		id: deal.id,
		data: { deal },
		disabled: deal.status !== "OPEN",
	});
	return (
		<div ref={setNodeRef} {...attributes} {...listeners} onClick={() => navigate(`/negocios/${deal.id}`)}>
			<DealCard deal={deal} dimmed={isDragging} />
		</div>
	);
}

function DealCard({ deal, overlay, dimmed }: { deal: DealListItem; overlay?: boolean; dimmed?: boolean }) {
	const next = deal.activities[0];
	const overdue = next && new Date(next.dueAt) < new Date();
	const idleDays = daysSince(deal.stageChangedAt);
	// Valor de base do cliente (success fee e % por faixa), mostrado junto com o valor do serviço
	const base = deal.pricing?.baseValue;
	const baseValue = typeof base === "number" || typeof base === "string" ? Number(base) || 0 : 0;
	return (
		<Box
			className="rounded-lg border p-3 space-y-2 cursor-pointer select-none"
			sx={{
				bgcolor: "background.paper",
				opacity: dimmed ? 0.4 : deal.status === "STAND_BY" ? 0.6 : 1,
				boxShadow: overlay ? 6 : 0,
				"&:hover": { borderColor: "primary.main" },
			}}
			data-cy={`deal-card-${deal.id}`}
		>
			<div className="flex items-start justify-between gap-2">
				<div className="min-w-0">
					<Typography variant="body2" className="font-semibold leading-snug line-clamp-2 break-words">
						{deal.company.name}
					</Typography>
					<Typography variant="caption" color="text.secondary" component="div" className="line-clamp-2 break-words">
						{deal.service.name}
					</Typography>
				</div>
				<TemperatureDot value={deal.temperature} />
			</div>
			<div className="flex items-end justify-between gap-2">
				<div className="min-w-0">
					<Typography
						variant="body2"
						className="font-bold"
						color={toNumber(deal.amount) ? "text.primary" : "warning.main"}
						title="Valor do serviço (o que a LocX recebe)"
					>
						{toNumber(deal.amount) ? formatCurrency(toNumber(deal.amount)) : "Sem valor: preencha"}
					</Typography>
					{!!baseValue && (
						<Typography variant="caption" color="text.secondary" component="div" title="Valor de base do cliente">
							Base {formatCompactCurrency(baseValue)}
						</Typography>
					)}
				</div>
				<Typography variant="caption" color="text.secondary" className="whitespace-nowrap">
					{formatMonth(deal.expectedMonth)}
				</Typography>
			</div>
			<div className="flex items-center gap-1.5 flex-wrap empty:hidden">
				{deal.status === "STAND_BY" && <Chip size="small" color="warning" label="Stand by" />}
				{deal.customerType === "RETURNING" && <Chip size="small" variant="outlined" label="Retomada" />}
				{deal._count.proposals > 0 && (
					<Chip size="small" variant="outlined" icon={<Paperclip size={12} />} label={`v${deal._count.proposals}`} />
				)}
			</div>
			<div className="flex items-end justify-between gap-2 pt-2 border-t">
				{next ? (
					<Typography
						variant="caption"
						color={overdue ? "error" : "text.secondary"}
						className="min-w-0 line-clamp-2 break-words"
						title={`${formatRelativeDay(next.dueAt)} · ${next.title ?? "Atividade"}`}
					>
						<AlarmClock size={13} className="inline -mt-0.5 mr-1" />
						{formatRelativeDay(next.dueAt)} · {next.title ?? "Atividade"}
					</Typography>
				) : (
					<Typography variant="caption" color="warning.main">
						Sem próxima atividade
					</Typography>
				)}
				<div className="flex items-center gap-1.5 shrink-0">
					<Typography variant="caption" color="text.disabled" title="Dias nesta etapa">
						{idleDays}d
					</Typography>
					<UserAvatar user={deal.owner} size={22} />
				</div>
			</div>
		</Box>
	);
}

function StageColumn({ stage, deals }: { stage: DealStage; deals: DealListItem[] }) {
	const { setNodeRef, isOver } = useDroppable({ id: stage });
	const meta = STAGE_META[stage];
	const total = deals.reduce((acc, d) => acc + toNumber(d.amount), 0);
	return (
		<Box
			ref={setNodeRef}
			data-stage-column={stage}
			className="flex flex-col shrink-0 snap-start w-[82vw] max-w-80 sm:w-72 lg:w-auto lg:max-w-none lg:flex-1 lg:basis-0 lg:min-w-[200px] lg:min-h-0 rounded-xl p-2 gap-2"
			sx={{ bgcolor: isOver ? "action.selected" : "surface.column", borderTop: `3px solid ${meta.color}` }}
		>
			<div className="px-1 pt-1">
				<div className="flex items-center gap-1.5 min-w-0">
					<Typography variant="subtitle2" className="font-bold truncate">
						{meta.label}
					</Typography>
					<InfoTip title={meta.hint} />
					<Box
						component="span"
						className="ml-auto shrink-0 rounded-full px-2 text-xs font-semibold tabular-nums leading-5"
						sx={{ bgcolor: "background.paper", color: "text.secondary" }}
					>
						{deals.length}
					</Box>
				</div>
				<Typography variant="body2" component="div" className="tabular-nums font-bold" title={formatCurrency(total)}>
					{formatCompactCurrency(total)}
				</Typography>
			</div>
			<div className="flex flex-col gap-2 lg:flex-1 lg:min-h-0 lg:overflow-y-auto scrollbar-thin">
				{deals.map((deal) => (
					<DraggableDealCard key={deal.id} deal={deal} />
				))}
				{deals.length === 0 && (
					<Typography variant="caption" color="text.disabled" className="text-center py-6">
						Arraste um negócio para cá
					</Typography>
				)}
			</div>
		</Box>
	);
}

export function PipelinePage() {
	const notify = useNotify();
	const { openCreateDeal } = useDealDialogs();
	const [filters, setFilters] = useDealFilters("pipelineFilters");
	const { data, isLoading } = useGetDealsQuery({ ...filters, status: filters.status || "OPEN,STAND_BY" });
	const [moveStage] = useMoveDealStageMutation();
	const [active, setActive] = useState<DealListItem | null>(null);
	const sensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
		useSensor(KeyboardSensor),
	);

	const deals = data?.data ?? [];
	const byStage = useMemo(
		() =>
			Object.fromEntries(STAGE_ORDER.map((s) => [s, deals.filter((d) => d.stage === s)])) as Record<
				DealStage,
				DealListItem[]
			>,
		[deals],
	);

	const handleDragStart = (event: DragStartEvent) => setActive(event.active.data.current?.deal ?? null);
	const handleDragEnd = async (event: DragEndEvent) => {
		setActive(null);
		const deal = event.active.data.current?.deal as DealListItem | undefined;
		const stage = event.over?.id as DealStage | undefined;
		if (!deal || !stage || deal.stage === stage) return;
		try {
			await moveStage({ id: deal.id, stage }).unwrap();
			notify.success(`${deal.company.name} foi para ${STAGE_META[stage].label}`);
		} catch (err) {
			notify.apiError(err);
		}
	};

	// Quadro em tela cheia: no notebook e na TV as colunas dividem toda a largura e
	// rolam por dentro; no celular a página rola e as colunas deslizam para o lado.
	return (
		<div className="flex flex-col lg:h-screen px-4 lg:px-6 pt-5 pb-4 gap-3">
			<PageHeader>
				<PageTitle
					title="Funil"
					icon={<KanbanSquare size={18} />}
					subInfo={`${deals.length} negócio(s) · ${formatCompactCurrency(deals.reduce((a, d) => a + toNumber(d.amount), 0))}`}
				/>
				{/* No computador o botão fixo do menu lateral já cria negócios: aqui só aparece no celular */}
				<Button startIcon={<Plus size={16} />} onClick={() => openCreateDeal()} sx={{ display: { lg: "none" } }}>
					Novo negócio
				</Button>
			</PageHeader>
			<DealFilterBar filters={filters} onChange={setFilters} statusOptions="active" />
			{isLoading ? (
				<LoadingContent />
			) : (
				<DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
					<div className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-px-4 lg:snap-none lg:flex-1 lg:min-h-0 pb-2 -mx-4 px-4 lg:mx-0 lg:px-0 scrollbar-thin">
						{STAGE_ORDER.map((stage) => (
							<StageColumn key={stage} stage={stage} deals={byStage[stage]} />
						))}
					</div>
					<DragOverlay>{active && <DealCard deal={active} overlay />}</DragOverlay>
				</DndContext>
			)}
		</div>
	);
}
