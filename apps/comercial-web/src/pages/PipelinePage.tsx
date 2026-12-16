import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageTitle } from "@/components/layout/Page";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { useDealDialogs } from "@/features/deals/DealDialogsProvider";
import { DealFilterBar, useDealFilters } from "@/features/deals/DealFilterBar";
import { toNumber } from "@/features/deals/components";
import { STAGE_META, STAGE_ORDER, STALLED_DAYS } from "@/features/deals/constants";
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
import Typography from "@mui/material/Typography";
import { KanbanSquare, Plus } from "lucide-react";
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

/**
 * Card do funil: empresa, serviço, valor e próximo passo. O resto só aparece quando pede ação
 * (parado além do prazo da etapa, stand by, temperatura quente); o detalhe fica na página do negócio.
 */
function DealCard({ deal, overlay, dimmed }: { deal: DealListItem; overlay?: boolean; dimmed?: boolean }) {
	const next = deal.activities[0];
	const overdue = next && new Date(next.dueAt) < new Date();
	const idleDays = daysSince(deal.stageChangedAt);
	const stalled = deal.status === "OPEN" && idleDays >= STALLED_DAYS[deal.stage];
	const amount = toNumber(deal.amount);
	return (
		<Box
			className="rounded-lg border p-3 space-y-1.5 cursor-pointer select-none"
			sx={{
				bgcolor: "background.paper",
				opacity: dimmed ? 0.4 : deal.status === "STAND_BY" ? 0.6 : 1,
				boxShadow: overlay ? 6 : 0,
				"&:hover": { borderColor: "primary.main" },
			}}
			data-cy={`deal-card-${deal.id}`}
		>
			<div className="flex items-start justify-between gap-2">
				<Typography variant="body2" className="font-semibold leading-snug line-clamp-2 break-words min-w-0">
					{deal.company.name}
				</Typography>
				<UserAvatar user={deal.owner} size={20} />
			</div>
			<Typography variant="caption" color="text.secondary" component="div" className="line-clamp-1 break-words">
				{deal.service.name}
			</Typography>
			<Typography
				variant="body2"
				className="font-bold"
				color={amount ? "text.primary" : "text.secondary"}
				title="Valor do serviço (o que a LocX recebe)"
			>
				{amount ? formatCurrency(amount) : "Sem valor"}
			</Typography>
			<div className="pt-1.5 border-t space-y-0.5">
				{next ? (
					<Typography
						variant="caption"
						color={overdue ? "error" : "text.secondary"}
						component="div"
						className="line-clamp-2 break-words"
						title={`${formatRelativeDay(next.dueAt)} · ${next.title ?? "Atividade"}`}
					>
						{overdue ? "Atrasado: " : ""}
						{formatRelativeDay(next.dueAt)} · {next.title ?? "Atividade"}
					</Typography>
				) : (
					<Typography variant="caption" color="warning.main" component="div">
						Sem próximo passo
					</Typography>
				)}
				{(stalled || deal.status === "STAND_BY" || deal.temperature === "HOT") && (
					<Typography variant="caption" color="text.secondary" component="div">
						{[
							deal.status === "STAND_BY" ? "Stand by" : null,
							stalled ? `Parado há ${idleDays} dias` : null,
							deal.temperature === "HOT" ? "Quente" : null,
						]
							.filter(Boolean)
							.join(" · ")}
					</Typography>
				)}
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
					<Typography variant="subtitle2" className="font-bold truncate" title={meta.hint}>
						{meta.label}
					</Typography>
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
