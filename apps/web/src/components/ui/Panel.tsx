import { InfoTip } from "@/components/ui/InfoTip";
import { DrillNumber, drillHref } from "@/features/dashboard/components";
import { ExportMenu } from "@/features/dashboard/export/ExportMenu";
import type { ExportTable } from "@/features/dashboard/export/export";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { TrendingDown, TrendingUp } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { Link } from "react-router";

/*
 * Kit visual único do CRM RE. Todo módulo monta cartões e indicadores com estes componentes, para as
 * telas terem o mesmo cabeçalho, espaçamento e comportamento.
 *
 * Regra do texto: no cartão ficam título, número e variação. Explicação de cálculo ("como é contado",
 * "o que entra") vai no `info` (ícone "i" com tooltip), nunca em parágrafo solto embaixo do gráfico.
 * `subtitle` é só para uma linha curta de contexto (ex.: "12 no período").
 */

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
			className={`group rounded-xl p-4 flex flex-col gap-3 min-w-0 ${className ?? ""}`}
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
						{exportMenu && (
							<span className="inline-flex transition-opacity [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
								{exportMenu}
							</span>
						)}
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

/** Indicador pequeno dentro de um painel: rótulo, número clicável e uma linha de contexto. */
export function Stat({
	label,
	value,
	ids,
	hint,
	tone,
}: { label: string; value: ReactNode; ids?: number[]; hint?: ReactNode; tone?: string }) {
	return (
		<div className="min-w-0">
			<Typography variant="caption" color="text.secondary" noWrap component="div">
				{label}
			</Typography>
			<Typography className="text-xl font-bold tabular-nums leading-tight" sx={{ color: tone }}>
				{ids ? (
					<DrillNumber ids={ids} title={label}>
						{value}
					</DrillNumber>
				) : (
					value
				)}
			</Typography>
			{hint && (
				<Typography variant="caption" color="text.secondary" component="div" noWrap>
					{hint}
				</Typography>
			)}
		</div>
	);
}

/** Seção de página de configuração ou formulário: o `hint` fica escrito porque orienta o preenchimento. */
export function Section({
	title,
	hint,
	info,
	action,
	children,
}: {
	title: string;
	hint?: string;
	info?: string;
	action?: ReactNode;
	children: ReactNode;
}) {
	return (
		<Panel title={title} subtitle={hint} info={info} action={action}>
			{children}
		</Panel>
	);
}
