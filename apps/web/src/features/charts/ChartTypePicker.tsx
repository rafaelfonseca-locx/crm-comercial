import type { ViewChart } from "@/store/api/@types/views.types";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import {
	ChartArea,
	ChartBar,
	ChartColumn,
	ChartColumnStacked,
	ChartLine,
	ChartPie,
	Donut,
	Filter,
	Grid3x3,
	Hash,
	Table2,
} from "lucide-react";
import type { ReactNode } from "react";

export const CHART_OPTIONS: { value: ViewChart; label: string; icon: ReactNode; hint: string }[] = [
	{ value: "number", label: "Número (KPI)", icon: <Hash size={16} />, hint: "Um número em destaque" },
	{ value: "bars", label: "Colunas", icon: <ChartColumn size={16} />, hint: "Comparar grupos" },
	{ value: "hbars", label: "Barras", icon: <ChartBar size={16} />, hint: "Ranking, nomes longos" },
	{ value: "stacked", label: "Empilhado", icon: <ChartColumnStacked size={16} />, hint: "Composição de cada grupo" },
	{ value: "line", label: "Linha", icon: <ChartLine size={16} />, hint: "Evolução no tempo" },
	{ value: "area", label: "Área", icon: <ChartArea size={16} />, hint: "Evolução com volume" },
	{ value: "pie", label: "Pizza", icon: <ChartPie size={16} />, hint: "Participação no total" },
	{ value: "donut", label: "Rosca", icon: <Donut size={16} />, hint: "Participação no total" },
	{ value: "funnel", label: "Funil", icon: <Filter size={16} />, hint: "Etapas e conversão entre elas" },
	{ value: "heatmap", label: "Mapa de calor", icon: <Grid3x3 size={16} />, hint: "Cruzamento de duas dimensões" },
	{ value: "table", label: "Tabela", icon: <Table2 size={16} />, hint: "Números exatos" },
];

/** Tipo de gráfico pelo nome, com ícone e para que serve: usado no montador de visões. */
export function ChartTypeSelect({
	value,
	onChange,
	options,
}: {
	value: ViewChart;
	onChange: (chart: ViewChart) => void;
	options?: ViewChart[];
}) {
	const list = options ? CHART_OPTIONS.filter((o) => options.includes(o.value)) : CHART_OPTIONS;
	return (
		<TextField
			select
			size="small"
			label="Tipo de gráfico"
			value={value}
			onChange={(e) => onChange(e.target.value as ViewChart)}
			sx={{ minWidth: 200 }}
			slotProps={{
				select: {
					renderValue: (v) => {
						const o = CHART_OPTIONS.find((c) => c.value === v);
						return (
							<span className="inline-flex items-center gap-2">
								{o?.icon}
								{o?.label}
							</span>
						);
					},
				},
			}}
		>
			{list.map((o) => (
				<MenuItem key={o.value} value={o.value}>
					<ListItemIcon>{o.icon}</ListItemIcon>
					<ListItemText primary={o.label} secondary={o.hint} />
				</MenuItem>
			))}
		</TextField>
	);
}

/** Escolha do tipo de visualização em ícones (com o nome no tooltip). */
export function ChartTypePicker({
	value,
	onChange,
	options,
	size = "small",
}: {
	value: ViewChart;
	onChange: (chart: ViewChart) => void;
	options?: ViewChart[];
	size?: "small" | "medium";
}) {
	const list = options ? CHART_OPTIONS.filter((o) => options.includes(o.value)) : CHART_OPTIONS;
	return (
		<ToggleButtonGroup
			exclusive
			size={size}
			value={value}
			onChange={(_e, v: ViewChart | null) => v && onChange(v)}
			aria-label="Tipo de gráfico"
			className="flex-wrap"
		>
			{list.map((o) => (
				<Tooltip key={o.value} title={`${o.label}: ${o.hint}`}>
					<ToggleButton value={o.value} aria-label={o.label} sx={{ px: 1, py: 0.5 }}>
						{o.icon}
					</ToggleButton>
				</Tooltip>
			))}
		</ToggleButtonGroup>
	);
}
