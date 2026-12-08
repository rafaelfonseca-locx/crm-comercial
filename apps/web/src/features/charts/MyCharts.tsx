import { LoadingContent } from "@/components/feedback/LoadingContent";
import { EmptyState } from "@/components/ui/EmptyState";
import { usePersistentState } from "@/hooks/usePersistentState";
import type { ViewChart } from "@/store/api/@types/views.types";
import { useGetSavedViewsQuery } from "@/store/api/endpoints/views.endpoints";
import Button from "@mui/material/Button";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Typography from "@mui/material/Typography";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { SavedViewCard } from "./ViewPanel";

/**
 * "Meus gráficos" no Início: cada pessoa escolhe quais visões salvas aparecem (guardado no navegador)
 * e pode trocar o tipo de gráfico de cada uma. Sem escolha, mostra as visões padrão da equipe.
 */
export function MyCharts() {
	const { data, isLoading } = useGetSavedViewsQuery();
	const [prefs, setPrefs] = usePersistentState<{ ids: string[] | null; charts: Record<string, ViewChart> }>(
		"dashboard.myCharts",
		{ ids: null, charts: {} },
	);
	const [anchor, setAnchor] = useState<HTMLElement | null>(null);
	if (isLoading) return <LoadingContent />;
	const views = data?.data ?? [];
	const ids = prefs.ids ?? views.filter((v) => v.pinned).map((v) => v.id);
	const shown = ids.map((id) => views.find((v) => v.id === id)).filter((v) => !!v);
	const available = views.filter((v) => !ids.includes(v.id));
	return (
		<section className="flex flex-col gap-3">
			<div className="flex justify-between items-center gap-2 flex-wrap">
				<div>
					<Typography variant="subtitle1" className="font-bold">
						Meus gráficos
					</Typography>
					<Typography variant="body2" color="text.secondary">
						Monte o seu painel com as visões salvas. Troque o tipo de gráfico em cada cartão e exporte para Excel,
						imagem ou PDF.
					</Typography>
				</div>
				<div className="flex gap-2">
					<Button component={Link} to="/visoes" size="small">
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
					compact
					title="Nenhum gráfico no seu painel"
					description={
						views.length
							? "Use Adicionar gráfico para escolher entre as visões salvas."
							: "Crie uma visão em Visões (há modelos prontos, como Onde o lead trava) e salve para trazê-la para cá."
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
		</section>
	);
}
