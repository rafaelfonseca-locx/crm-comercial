import { LoadingContent } from "@/components/feedback/LoadingContent";
import { KanbanBoard } from "@/features/pipeline/components/KanbanBoard";
import { DEFAULT_PIPELINE_FILTERS, PipelineFilters } from "@/features/pipeline/components/PipelineFilters";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useGetLeadsQuery } from "@/store/api/hooks";
import { formatCurrency } from "@/utils/formatters";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { Maximize2, Minimize2, Rows3 } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";

export function PipelinePage() {
	const [filters, setFilters] = usePersistentState("pipelineFilters.v2", DEFAULT_PIPELINE_FILTERS);
	const search = useDeferredValue(filters.search.trim().toLowerCase());
	const { data, isLoading } = useGetLeadsQuery(
		{
			status: "OPEN",
			take: 1000,
			mine: filters.scope === "mine",
			ownerId: filters.ownerId || undefined,
			channel: filters.channel || undefined,
			temperature: filters.temperature || undefined,
			campaignId: filters.campaignId ? Number(filters.campaignId) : undefined,
			orderByColumn: "createdAt",
			orderByAsc: false,
		},
		{ pollingInterval: 60_000 },
	);

	const leads = useMemo(() => {
		const all = data?.data ?? [];
		if (!search) return all;
		return all.filter((l) => [l.name, l.companyName, l.email].some((v) => v?.toLowerCase().includes(search)));
	}, [data, search]);
	const total = leads.reduce((acc, l) => acc + (l.estimatedValue ?? 0), 0);

	// Tela cheia de verdade (sem menu e sem barra do navegador): bom para TV na sala do comercial
	const boardRef = useRef<HTMLDivElement>(null);
	const [fullscreen, setFullscreen] = useState(false);
	useEffect(() => {
		const onChange = () => setFullscreen(document.fullscreenElement === boardRef.current);
		document.addEventListener("fullscreenchange", onChange);
		return () => document.removeEventListener("fullscreenchange", onChange);
	}, []);
	const toggleFullscreen = () => {
		if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
		else boardRef.current?.requestFullscreen?.().catch(() => undefined);
	};

	return (
		<Box
			ref={boardRef}
			className={`flex flex-col ${fullscreen ? "h-screen" : "h-[calc(100vh-56px)] lg:h-screen"} px-4 lg:px-5 pt-4 pb-3 gap-3`}
			sx={{ bgcolor: "background.default" }}
		>
			<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
				<div className="mr-2">
					<Typography component="h1" className="text-xl font-bold leading-tight">
						Pipeline
					</Typography>
					<Typography variant="caption" color="text.secondary" className="tabular-nums">
						{leads.length} em aberto · {formatCurrency(total)}/mês
					</Typography>
				</div>
				<PipelineFilters value={filters} onChange={setFilters} />
				<div className="flex gap-2 ml-auto">
					<Tooltip title={fullscreen ? "Sair da tela cheia" : "Tela cheia"}>
						<IconButton
							onClick={toggleFullscreen}
							aria-label={fullscreen ? "Sair da tela cheia" : "Tela cheia"}
							className="hidden! sm:inline-flex!"
							sx={{ border: 1, borderColor: "divider", bgcolor: "background.paper" }}
						>
							{fullscreen ? <Minimize2 size={18} strokeWidth={1.75} /> : <Maximize2 size={18} strokeWidth={1.75} />}
						</IconButton>
					</Tooltip>
					<Tooltip title="Ver em lista">
						<IconButton
							component={Link}
							to="/leads"
							aria-label="Ver em lista"
							sx={{ border: 1, borderColor: "divider", bgcolor: "background.paper" }}
						>
							<Rows3 size={18} strokeWidth={1.75} />
						</IconButton>
					</Tooltip>
				</div>
			</div>
			<div className="flex-1 min-h-0 overflow-x-auto scrollbar-none">
				{isLoading ? <LoadingContent /> : <KanbanBoard leads={leads} />}
			</div>
		</Box>
	);
}
