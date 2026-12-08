import { InfoTip } from "@/components/ui/InfoTip";
import { useIsDarkMode } from "@/hooks/useStageColor";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { TrendingDown, TrendingUp } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useRef } from "react";
import { Link, useNavigate } from "react-router";
import { ExportMenu } from "./export/ExportMenu";
import type { ExportTable } from "./export/export";

/** Link para a lista de leads com exatamente estes ids (a lista por trás de um número). */
export function drillHref(ids: number[], title: string) {
	return `/leads?${new URLSearchParams({ ids: ids.join(","), titulo: title })}`;
}

/** Variação relativa entre o período atual e o anterior (null quando não há base). */
export const relativeDelta = (current: number | null, previous: number | null) =>
	current === null || previous === null || previous === 0 ? null : (current - previous) / previous;

/** Número que abre a lista de leads por trás dele. Sem leads, fica só o texto. */
export function DrillNumber({
	ids,
	title,
	children,
	className,
	strong,
}: { ids: number[]; title: string; children: ReactNode; className?: string; strong?: boolean }) {
	if (!ids.length) return <span className={`tabular-nums ${className ?? ""}`}>{children}</span>;
	return (
		<Typography
			component={Link}
			to={drillHref(ids, title)}
			variant="inherit"
			title={`Ver ${ids.length} ${ids.length === 1 ? "lead" : "leads"}`}
			className={`tabular-nums ${className ?? ""}`}
			fontWeight={strong ? 600 : undefined}
			sx={{
				color: "inherit",
				textDecoration: "underline dotted",
				textUnderlineOffset: 3,
				textDecorationColor: "var(--mui-palette-text-disabled)",
				"&:hover": { textDecorationStyle: "solid", textDecorationColor: "currentColor" },
			}}
		>
			{children}
		</Typography>
	);
}

/** Cor única para gráficos de uma série: amarelo LocX (um tom mais fechado no claro, para contraste). Os valores sempre aparecem escritos. */
export function useSeriesColor() {
	return useIsDarkMode() ? "#FFCC00" : "#F2B705";
}

export function Panel({
	title,
	subtitle,
	action,
	children,
	className,
	info,
	exportTable,
}: {
	title: string;
	subtitle?: string;
	action?: ReactNode;
	children: ReactNode;
	className?: string;
	info?: string;
	/** Monta a tabela do cartão na hora de exportar (Excel, CSV, imagem do gráfico e PDF). */
	exportTable?: () => Omit<ExportTable, "title"> & { title?: string };
}) {
	const ref = useRef<HTMLDivElement>(null);
	const exportMenu = exportTable && (
		<ExportMenu
			chartRef={ref}
			subtitle={subtitle}
			getTable={() => {
				const table = exportTable();
				return { ...table, title: table.title ?? title };
			}}
		/>
	);
	return (
		<Paper
			ref={ref}
			className={`rounded-xl p-4 flex flex-col gap-3 min-w-0 ${className ?? ""}`}
			sx={{ border: 1, borderColor: "divider" }}
		>
			<div className="flex items-start justify-between gap-2">
				<div>
					<div className="flex items-center gap-1.5">
						<Typography variant="subtitle2" className="font-bold">
							{title}
						</Typography>
						{info && <InfoTip title={info} />}
					</div>
					{subtitle && (
						<Typography variant="caption" color="text.secondary">
							{subtitle}
						</Typography>
					)}
				</div>
				{(action || exportMenu) && (
					<div className="flex items-center gap-1 shrink-0">
						{action}
						{exportMenu}
					</div>
				)}
			</div>
			{children}
		</Paper>
	);
}

type KpiTileProps = {
	label: string;
	value: string;
	hint?: string;
	delta?: number | null;
	icon: ReactNode;
	info?: string;
	/** Torna o indicador clicável (ex.: abre a lista filtrada) */
	to?: string;
	/** Leads por trás do número: o indicador abre essa lista */
	ids?: number[];
	/** Quando menor é melhor (ex.: perdas, ciclo de venda), a queda aparece em verde */
	lowerIsBetter?: boolean;
	/** "points" mostra a variação em pontos percentuais (para taxas) */
	deltaUnit?: "percent" | "points";
};

/** Indicador único: o número é o protagonista, sem gráfico. */
export function KpiTile({
	label,
	value,
	hint,
	delta,
	icon,
	info,
	ids,
	lowerIsBetter,
	deltaUnit = "percent",
	...props
}: KpiTileProps) {
	const to = ids?.length ? drillHref(ids, label) : props.to;
	const good = delta !== undefined && delta !== null && (lowerIsBetter ? delta <= 0 : delta >= 0);
	return (
		<Paper
			component={to ? Link : "div"}
			{...(to ? { to } : {})}
			className="rounded-xl p-4 flex flex-col gap-2 min-w-0"
			sx={{ border: 1, borderColor: "divider", ...(to ? { "&:hover": { borderColor: "text.disabled" } } : {}) }}
		>
			<div className="flex items-center justify-between gap-2">
				<div className="flex items-center gap-1 min-w-0">
					<Typography variant="caption" color="text.secondary" fontWeight={500} noWrap>
						{label}
					</Typography>
					{info && <InfoTip title={info} size={12} />}
				</div>
				<Box className="opacity-50">{icon}</Box>
			</div>
			<Typography className="text-2xl font-bold tabular-nums tracking-tight leading-none">{value}</Typography>
			<div className="flex items-center gap-1.5 min-h-4">
				{delta !== undefined && delta !== null && (
					<Typography
						variant="caption"
						fontWeight={600}
						className="flex items-center gap-0.5"
						color={good ? "success.main" : "error.main"}
						title="Comparado com o período anterior de mesmo tamanho"
					>
						{delta >= 0 ? <TrendingUp size={13} strokeWidth={2} /> : <TrendingDown size={13} strokeWidth={2} />}
						{delta >= 0 ? "+" : ""}
						{Math.round(delta * 100)}
						{deltaUnit === "points" ? " p.p." : "%"}
					</Typography>
				)}
				{hint && (
					<Typography variant="caption" color="text.secondary" noWrap>
						{hint}
					</Typography>
				)}
			</div>
		</Paper>
	);
}

type BarRow = {
	key: string;
	label: ReactNode;
	value: number;
	display: string;
	tooltip: string;
	aside?: ReactNode;
	/** Leads por trás da barra: clicar abre a lista */
	ids?: number[];
	drillTitle?: string;
};

/** Barras horizontais de uma série, com rótulo direto e tooltip por barra. */
export function HorizontalBars({ rows, labelWidth = 120 }: { rows: BarRow[]; labelWidth?: number }) {
	const color = useSeriesColor();
	const navigate = useNavigate();
	const max = Math.max(1, ...rows.map((r) => r.value));
	return (
		<ul className="space-y-2">
			{rows.map((row) => (
				<li key={row.key} className="flex items-center gap-3">
					<Typography variant="body2" className="shrink-0 truncate" sx={{ width: labelWidth }}>
						{row.label}
					</Typography>
					<Tooltip title={row.tooltip} placement="top" followCursor>
						<div
							className={`flex-1 flex items-center gap-2 h-7 min-w-0 ${row.ids?.length ? "cursor-pointer" : "cursor-default"}`}
							{...(row.ids?.length
								? {
										role: "link",
										tabIndex: 0,
										onClick: () => navigate(drillHref(row.ids ?? [], row.drillTitle ?? row.tooltip)),
										onKeyDown: (e: KeyboardEvent) =>
											e.key === "Enter" && navigate(drillHref(row.ids ?? [], row.drillTitle ?? row.tooltip)),
									}
								: {})}
						>
							<Box
								className="h-full"
								sx={{
									width: `${Math.max(row.value > 0 ? 2 : 0, (row.value / max) * 100)}%`,
									bgcolor: color,
									borderRadius: "0 4px 4px 0",
									transition: "width 300ms",
								}}
							/>
							<Typography variant="body2" fontWeight={600} className="tabular-nums shrink-0">
								{row.display}
							</Typography>
						</div>
					</Tooltip>
					{row.aside && <div className="shrink-0 w-14 text-right">{row.aside}</div>}
				</li>
			))}
		</ul>
	);
}
