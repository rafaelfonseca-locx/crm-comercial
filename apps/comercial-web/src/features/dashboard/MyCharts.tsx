import { LoadingContent } from "@/components/feedback/LoadingContent";
import { EmptyState } from "@/components/ui/EmptyState";
import { SavedViewCard } from "@/features/charts/ViewPanel";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useGetSavedViewsQuery } from "@/store/api/growthApi";
import type { ViewChart } from "@/store/api/types";
import Button from "@mui/material/Button";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Typography from "@mui/material/Typography";
import { Plus } from "lucide-react";
import { useState } from "react";

/**
 * Painel montável: cada pessoa escolhe quais visões salvas aparecem aqui (guardado no navegador)
 * e pode trocar o tipo de gráfico de cada uma. Sem escolha, mostra as visões padrão da equipe.
 */
export function MyCharts({ onCreate }: { onCreate: () => void }) {
	const { data, isLoading } = useGetSavedViewsQuery();
	const [prefs, setPrefs] = usePersistentState<{ ids: string[] | null; charts: Record<string, ViewChart> }>(
		"comercial.dashboard.custom",
		{ ids: null, charts: {} },
	);
	const [anchor, setAnchor] = useState<HTMLElement | null>(null);
	if (isLoading) return <LoadingContent />;
	const views = data?.data ?? [];
	const ids = prefs.ids ?? views.filter((v) => v.pinned).map((v) => v.id);
	const shown = ids.map((id) => views.find((v) => v.id === id)).filter((v) => !!v);
	const available = views.filter((v) => !ids.includes(v.id));
	return (
		<div className="flex flex-col gap-4">
			<div className="flex justify-between items-center gap-2 flex-wrap">
				<Typography variant="body2" className="inline-flex items-center gap-1.5">
					Escolha quais visões salvas aparecem aqui
				</Typography>
				<div className="flex gap-2">
					<Button size="small" onClick={onCreate}>
						Criar visão
					</Button>
					<Button
						size="small"
						variant="contained"
						startIcon={<Plus size={16} />}
						onClick={(e) => setAnchor(e.currentTarget)}
						disabled={!available.length}
					>
						Adicionar gráfico
					</Button>
					<Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
						{available.map((v) => (
							<MenuItem
								key={v.id}
								onClick={() => {
									setPrefs({ ...prefs, ids: [...ids, v.id] });
									setAnchor(null);
								}}
							>
								{v.name}
								<span className="ml-2 text-xs opacity-60">{v.owner.name}</span>
							</MenuItem>
						))}
					</Menu>
				</div>
			</div>
			{shown.length === 0 ? (
				<EmptyState
					title="Nenhum gráfico no seu painel"
					description={
						views.length
							? "Use Adicionar gráfico para escolher entre as visões salvas."
							: "Crie uma visão em Visões (há modelos prontos, como Onde o negócio trava) e salve para trazê-la para cá."
					}
				/>
			) : (
				<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
					{shown.map((v) => (
						<SavedViewCard
							key={v.id}
							view={v}
							chart={prefs.charts[v.id]}
							onChartChange={(chart) => setPrefs({ ...prefs, charts: { ...prefs.charts, [v.id]: chart } })}
							onRemove={() => setPrefs({ ...prefs, ids: ids.filter((id) => id !== v.id) })}
						/>
					))}
				</div>
			)}
		</div>
	);
}
