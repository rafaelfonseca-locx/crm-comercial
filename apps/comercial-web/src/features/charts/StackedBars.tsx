import { BarChart } from "@mui/x-charts/BarChart";

export type StackedPart = { key: string; label: string; color: string };
export type StackedRow = { key: string; label: string; values: Record<string, number> };

/**
 * Barras horizontais empilhadas (MUI X Charts): uma barra por linha, cada parte com a sua cor.
 * Passar o mouse mostra todas as partes da linha no tooltip; clicar chama `onSelect` com a linha.
 * A legenda fica em cima; os valores aparecem no tooltip, não escritos em volta das barras.
 */
export function StackedBars({
	rows,
	parts,
	format,
	formatAxis = format,
	onSelect,
	labelWidth = 140,
	rowHeight = 36,
}: {
	rows: StackedRow[];
	parts: StackedPart[];
	format: (value: number) => string;
	formatAxis?: (value: number) => string;
	onSelect?: (rowKey: string) => void;
	labelWidth?: number;
	rowHeight?: number;
}) {
	const single = parts.length === 1;
	return (
		<BarChart
			height={Math.max(140, rows.length * rowHeight + (single ? 40 : 70))}
			layout="horizontal"
			yAxis={[{ scaleType: "band", data: rows.map((r) => r.label), disableTicks: true }]}
			xAxis={[{ valueFormatter: (v: number) => formatAxis(v), disableTicks: true, tickNumber: 4 }]}
			series={parts.map((p) => ({
				id: p.key,
				label: p.label,
				color: p.color,
				stack: "total",
				data: rows.map((r) => r.values[p.key] ?? 0),
				valueFormatter: (v: number | null) => (v === null ? "-" : format(v)),
			}))}
			borderRadius={4}
			grid={{ vertical: true }}
			tooltip={{ trigger: "axis" }}
			margin={{ left: labelWidth, right: 16, top: single ? 10 : 40, bottom: 28 }}
			slotProps={{
				legend: {
					hidden: single,
					position: { vertical: "top", horizontal: "left" },
					itemMarkWidth: 10,
					itemMarkHeight: 10,
					markGap: 5,
					itemGap: 14,
					labelStyle: { fontSize: 12 },
				},
			}}
			onItemClick={(_e, item) => {
				const row = rows[item.dataIndex];
				if (row) onSelect?.(row.key);
			}}
			sx={{
				"& .MuiChartsGrid-line": { strokeDasharray: "3 3", opacity: 0.5 },
				"& .MuiChartsAxis-left .MuiChartsAxis-line": { display: "none" },
				...(onSelect ? { "& .MuiBarElement-root": { cursor: "pointer" } } : {}),
			}}
		/>
	);
}
