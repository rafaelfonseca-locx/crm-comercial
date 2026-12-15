import { useIsDarkMode } from "@/hooks/useStageColor";
import type { LeadStage } from "@/store/api/@types/lead.types";
import type { ViewChart, ViewGroup } from "@/store/api/@types/views.types";
import { STAGE_COLORS } from "@/theme/stages";
import { BarChart } from "@mui/x-charts/BarChart";
import { LineChart } from "@mui/x-charts/LineChart";
import { PieChart } from "@mui/x-charts/PieChart";
import { useCallback, useRef, useState } from "react";
import { MAX_CATEGORIES, NEUTRAL, categoricalColors } from "./palette";

export type SeriesKey = { key: string; label: string };

export type ChartViewProps = {
	groups: ViewGroup[];
	series?: SeriesKey[];
	chart: ViewChart;
	/** Formata um valor (moeda, %, dias...). */
	format: (value: number) => string;
	/** Formato curto para os eixos. */
	formatAxis?: (value: number) => string;
	/** Soma faz sentido (quantidade e valores)? Médias e taxas não empilham nem viram pizza. */
	additive: boolean;
	/** Dimensões usadas, para cores fixas (etapas têm cor própria). */
	groupBy?: string;
	breakdownBy?: string;
	total?: number;
	onDrill?: (groupKey: string, seriesKey?: string) => void;
	height?: number;
	/** Funil: mostra a taxa de passagem entre faixas (só quando os grupos são etapas sucessivas de uma mesma coorte). */
	showRates?: boolean;
	/** Rótulo do valor (eixo e tabela). */
	valueLabel?: string;
	groupLabel?: string;
};

/** Largura do contêiner, para dimensionar a legenda. */
function useWidth() {
	const [width, setWidth] = useState(0);
	const observer = useRef<ResizeObserver | null>(null);
	const ref = useCallback((node: HTMLDivElement | null) => {
		observer.current?.disconnect();
		if (!node) return;
		observer.current = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
		observer.current.observe(node);
	}, []);
	return [ref, width] as const;
}

const truncate = (text: string, max = 22) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** Cor fixa por entidade: etapas usam a cor da etapa; "Não informado" e "Outros" ficam neutros. */
function useColorFor(dimension?: string) {
	const dark = useIsDarkMode();
	const palette = categoricalColors(dark);
	const neutral = dark ? NEUTRAL.dark : NEUTRAL.light;
	return (key: string, index: number) => {
		if (key === "none" || key === "__other") return neutral;
		if (dimension === "stage" && key in STAGE_COLORS) return STAGE_COLORS[key as LeadStage][dark ? "dark" : "light"];
		return palette[index % palette.length];
	};
}

/** Até 8 fatias; as menores viram "Outros" (só para medidas que somam). */
function foldOthers(groups: ViewGroup[]) {
	if (groups.length <= MAX_CATEGORIES) return groups;
	const sorted = [...groups].sort((a, b) => b.value - a.value);
	const keep = sorted.slice(0, MAX_CATEGORIES - 1);
	const rest = sorted.slice(MAX_CATEGORIES - 1);
	return [
		...keep,
		{
			key: "__other",
			label: `Outros (${rest.length})`,
			value: rest.reduce((a, g) => a + g.value, 0),
			count: rest.reduce((a, g) => a + g.count, 0),
		},
	];
}

export function ChartView(props: ChartViewProps) {
	const { groups, chart, format, additive, total, onDrill } = props;
	const series = props.series ?? [];
	const height = props.height ?? 320;
	const colorForGroup = useColorFor(props.groupBy);
	const colorForSeries = useColorFor(props.breakdownBy);
	const axisFormat = props.formatAxis ?? format;
	const dark = useIsDarkMode();
	const palette = categoricalColors(dark);
	const [box, width] = useWidth();

	if (chart === "number")
		return (
			<button
				type="button"
				onClick={() => onDrill?.("all")}
				className="text-4xl font-bold hover:underline text-left py-6"
				disabled={!onDrill}
			>
				{format(total ?? groups.reduce((a, g) => a + g.value, 0))}
			</button>
		);

	if (chart === "table") return <DataTable {...props} series={series} />;
	if (chart === "heatmap") return <Heatmap {...props} series={series} />;
	// Funil numa cor só: a largura já conta a história; cor por etapa só disputaria atenção.
	if (chart === "funnel") return <Funnel {...props} colorFor={() => palette[0]} />;

	if ((chart === "pie" || chart === "donut") && additive) {
		const data = foldOthers(groups.filter((g) => g.value > 0));
		const sum = data.reduce((a, g) => a + g.value, 0) || 1;
		return (
			<PieChart
				height={height}
				series={[
					{
						data: data.map((g, i) => ({
							id: g.key,
							value: g.value,
							label: truncate(g.label, 28),
							color: colorForGroup(g.key, i),
						})),
						innerRadius: chart === "donut" ? "55%" : 0,
						paddingAngle: 1,
						cornerRadius: 4,
						arcLabel: (item) => (item.value / sum >= 0.08 ? `${Math.round((item.value / sum) * 100)}%` : ""),
						arcLabelMinAngle: 20,
						valueFormatter: (item) => `${format(item.value)} (${Math.round((item.value / sum) * 100)}%)`,
						highlightScope: { fade: "global", highlight: "item" },
					},
				]}
				margin={{ right: 200 }}
				slotProps={{ legend: { direction: "column", position: { vertical: "middle", horizontal: "right" } } }}
				onItemClick={(_e, item) => {
					const g = data[item.dataIndex];
					if (g && g.key !== "__other") onDrill?.(g.key);
				}}
			/>
		);
	}

	const labels = groups.map((g) => g.label);
	const multi = series.length > 0;
	const stack = (chart === "stacked" || chart === "area") && additive && multi ? "total" : undefined;
	const chartSeries = multi
		? series.map((s, i) => ({
				id: s.key,
				label: truncate(s.label, 28),
				data: groups.map((g) => g.series?.[s.key]?.value ?? (additive ? 0 : null)),
				color: colorForSeries(s.key, i),
				stack,
				valueFormatter: (v: number | null) => (v === null ? "-" : format(v)),
			}))
		: [
				{
					id: "value",
					label: props.valueLabel,
					data: groups.map((g) => g.value),
					color: palette[0],
					valueFormatter: (v: number | null) => (v === null ? "-" : format(v)),
				},
			];
	const hideLegend = !multi;
	// Legenda compacta; a margem de cima cresce com o número de linhas que ela ocupa
	const legendWidth = series.reduce((a, s) => a + 34 + Math.min(s.label.length, 28) * 6.5, 0);
	const top = multi ? 24 + Math.ceil(legendWidth / Math.max(240, (width || 520) - 40)) * 22 : 20;
	const legend = {
		hidden: hideLegend,
		itemMarkWidth: 10,
		itemMarkHeight: 10,
		markGap: 5,
		itemGap: 12,
		labelStyle: { fontSize: 12 },
	};

	if (chart === "line" || chart === "area")
		return (
			<div ref={box}>
				<LineChart
					height={height}
					xAxis={[{ scaleType: "point", data: labels, valueFormatter: (v: string) => truncate(v, 14) }]}
					yAxis={[{ valueFormatter: (v: number) => axisFormat(v) }]}
					series={chartSeries.map((s) => ({
						...s,
						area: chart === "area",
						showMark: groups.length <= 24,
						curve: "monotoneX" as const,
					}))}
					grid={{ horizontal: true }}
					margin={{ left: 72, top }}
					slotProps={{ legend }}
					onAxisClick={(_e, d) => {
						const g = d ? groups[d.dataIndex] : undefined;
						if (g) onDrill?.(g.key);
					}}
				/>
			</div>
		);

	const horizontal = chart === "hbars";
	const manyLabels = !horizontal && groups.length > 6;
	const longest = Math.max(0, ...labels.map((l) => Math.min(l.length, 24)));
	const band = {
		scaleType: "band" as const,
		data: labels,
		valueFormatter: (v: string) => truncate(v, horizontal ? 24 : 14),
	};
	const values = { valueFormatter: (v: number) => axisFormat(v) };
	return (
		<div ref={box}>
			<BarChart
				height={horizontal ? Math.max(height, groups.length * (multi ? 34 : 28) + 60) : height}
				layout={horizontal ? "horizontal" : "vertical"}
				xAxis={[
					horizontal
						? values
						: { ...band, tickLabelStyle: manyLabels ? { angle: -35, textAnchor: "end", fontSize: 11 } : undefined },
				]}
				yAxis={[horizontal ? band : values]}
				series={chartSeries}
				borderRadius={4}
				grid={horizontal ? { vertical: true } : { horizontal: true }}
				margin={{
					left: horizontal ? Math.min(200, 16 + longest * 7) : 72,
					bottom: manyLabels ? 90 : 40,
					top,
				}}
				slotProps={{ legend }}
				onItemClick={(_e, item) => {
					const g = groups[item.dataIndex];
					if (g) onDrill?.(g.key, multi ? String(item.seriesId) : undefined);
				}}
			/>
		</div>
	);
}

// ------------------------------------------------------------------ Tabela

function DataTable({ groups, series = [], format, onDrill, groupLabel, valueLabel }: ChartViewProps) {
	const multi = series.length > 0;
	return (
		<div className="overflow-x-auto">
			<table className="w-full text-sm">
				<thead>
					<tr className="text-left opacity-70">
						<th className="py-1 pr-2">{groupLabel ?? "Grupo"}</th>
						<th className="py-1 px-2 text-right">Registros</th>
						{series.map((s) => (
							<th key={s.key} className="py-1 px-2 text-right whitespace-nowrap">
								{s.label}
							</th>
						))}
						<th className="py-1 pl-2 text-right">{multi ? "Total" : (valueLabel ?? "Valor")}</th>
					</tr>
				</thead>
				<tbody>
					{groups.map((g) => (
						<tr key={g.key} className="border-t border-gray-500/15 hover:bg-gray-500/5">
							<td className="py-1 pr-2">
								<button type="button" className="hover:underline text-left" onClick={() => onDrill?.(g.key)}>
									{g.label}
								</button>
							</td>
							<td className="py-1 px-2 text-right">{g.count}</td>
							{series.map((s) => {
								const cell = g.series?.[s.key];
								return (
									<td key={s.key} className="py-1 px-2 text-right">
										{cell ? (
											<button type="button" className="hover:underline" onClick={() => onDrill?.(g.key, s.key)}>
												{format(cell.value)}
											</button>
										) : (
											<span className="opacity-40">-</span>
										)}
									</td>
								);
							})}
							<td className="py-1 pl-2 text-right font-semibold">{format(g.value)}</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

// ------------------------------------------------------------------ Mapa de calor

function Heatmap({ groups, series = [], format, onDrill, groupLabel, valueLabel }: ChartViewProps) {
	const dark = useIsDarkMode();
	const columns = series.length ? series : [{ key: "__value", label: valueLabel ?? "Valor" }];
	const cellValue = (g: ViewGroup, key: string) => (key === "__value" ? g.value : g.series?.[key]?.value);
	const max = Math.max(1e-9, ...groups.flatMap((g) => columns.map((c) => cellValue(g, c.key) ?? 0)));
	// Escala sequencial de um só tom (azul): mais escuro = maior
	const rgb = dark ? "51,140,237" : "37,125,224";
	return (
		<div className="overflow-x-auto">
			<table className="text-sm border-separate" style={{ borderSpacing: 2 }}>
				<thead>
					<tr>
						<th className="text-left font-normal opacity-70 pr-2">{groupLabel}</th>
						{columns.map((c) => (
							<th
								key={c.key}
								className="font-normal opacity-70 px-2 text-center whitespace-nowrap max-w-32 truncate"
								title={c.label}
							>
								{c.label}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{groups.map((g) => (
						<tr key={g.key}>
							<td className="pr-2 whitespace-nowrap max-w-56 truncate" title={g.label}>
								{g.label}
							</td>
							{columns.map((c) => {
								const v = cellValue(g, c.key);
								const t = v ? v / max : 0;
								return (
									<td key={c.key} className="p-0">
										<button
											type="button"
											disabled={!v}
											onClick={() => onDrill?.(g.key, c.key === "__value" ? undefined : c.key)}
											title={`${g.label} · ${c.label}: ${v === undefined ? "-" : format(v)}`}
											className="w-full min-w-20 h-9 px-2 rounded text-right tabular-nums"
											style={{
												background: v ? `rgba(${rgb},${0.08 + t * 0.82})` : "transparent",
												color: t > 0.55 ? "#fff" : undefined,
											}}
										>
											{v === undefined ? <span className="opacity-30">-</span> : format(v)}
										</button>
									</td>
								);
							})}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

// ------------------------------------------------------------------ Funil

/**
 * Funil em SVG (exporta como imagem): uma faixa por grupo, centralizada, com a taxa de passagem
 * entre uma faixa e a seguinte. Faz mais sentido agrupado por etapa.
 */
function Funnel({
	groups,
	format,
	onDrill,
	showRates,
	colorFor,
}: ChartViewProps & { colorFor: (key: string, index: number) => string }) {
	const width = 640;
	const row = 44;
	const gap = showRates ? 22 : 8;
	const labelWidth = 150;
	const valueWidth = 120;
	const plot = width - labelWidth - valueWidth;
	const max = Math.max(1e-9, ...groups.map((g) => g.value));
	const height = groups.length * (row + gap);
	return (
		<svg
			viewBox={`0 0 ${width} ${height}`}
			width="100%"
			className="mx-auto block"
			style={{ maxWidth: width }}
			role="img"
			aria-label="Funil"
		>
			{groups.map((g, i) => {
				const w = Math.max(4, (g.value / max) * plot);
				const x = labelWidth + (plot - w) / 2;
				const y = i * (row + gap);
				const next = groups[i + 1];
				const rate = showRates && next && g.value > 0 ? next.value / g.value : null;
				return (
					<g
						key={g.key}
						// biome-ignore lint/a11y/useSemanticElements: faixa clicável dentro do SVG (não cabe um <button>)
						role="button"
						tabIndex={0}
						className="cursor-pointer"
						onClick={() => onDrill?.(g.key)}
						onKeyDown={(e) => e.key === "Enter" && onDrill?.(g.key)}
					>
						<title>{`${g.label}: ${format(g.value)} (${g.count} registros)`}</title>
						<text x={0} y={y + row / 2} dominantBaseline="middle" fontSize={13} fill="currentColor">
							{truncate(g.label, 20)}
						</text>
						<rect x={x} y={y} width={w} height={row} rx={4} fill={colorFor(g.key, i)} />
						<text
							x={width}
							y={y + row / 2}
							dominantBaseline="middle"
							textAnchor="end"
							fontSize={13}
							fontWeight={600}
							fill="currentColor"
						>
							{format(g.value)}
						</text>
						{rate !== null && (
							<text
								x={labelWidth + plot / 2}
								y={y + row + gap / 2}
								dominantBaseline="middle"
								textAnchor="middle"
								fontSize={11}
								fill="currentColor"
								opacity={0.7}
							>
								{`↓ ${Math.round(rate * 100)}% seguem`}
							</text>
						)}
					</g>
				);
			})}
		</svg>
	);
}
