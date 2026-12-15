import { useIsDarkMode } from "@/hooks/useStageColor";
import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import type { KeyboardEvent, ReactNode } from "react";
import { Link, useNavigate } from "react-router";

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
