import { InfoTip } from "@/components/ui/InfoTip";
import { ExportMenu } from "@/features/charts/ExportMenu";
import type { ExportTable } from "@/features/charts/export";
import { formatCurrency, formatPercent } from "@/utils/formatters";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { TrendingDown, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import { useRef } from "react";
import { Link } from "react-router";

/*
 * Kit visual único do CRM comercial. Todo módulo monta cartões e indicadores com estes componentes,
 * para as telas terem o mesmo cabeçalho, espaçamento e comportamento.
 *
 * Regra do texto: no cartão ficam título, número e variação. Explicação de cálculo ("como é contado",
 * "o que entra") vai no `info` (ícone "i" com tooltip), nunca em parágrafo solto embaixo do gráfico.
 */

/**
 * Cartão padrão: título com "i" opcional, ações à direita e, com `exportRows`, o botão Exportar
 * (Excel, CSV, imagem do gráfico e PDF), que só aparece ao passar o mouse ou focar o cartão. `accent` pinta a borda esquerda para chamar atenção (ex.: parados).
 */
export function Panel({
	title,
	info,
	subtitle,
	action,
	accent,
	exportRows,
	className = "",
	children,
}: {
	title: ReactNode;
	info?: ReactNode;
	subtitle?: ReactNode;
	action?: ReactNode;
	accent?: string;
	exportRows?: () => Omit<ExportTable, "title">;
	className?: string;
	children: ReactNode;
}) {
	const ref = useRef<HTMLDivElement>(null);
	const exportTitle = typeof title === "string" ? title : "Exportação";
	return (
		<Paper
			variant="outlined"
			className={`group rounded-xl p-4 flex flex-col gap-3 min-w-0 ${className}`}
			sx={accent ? { borderLeft: `4px solid ${accent}` } : undefined}
		>
			<div className="flex items-start justify-between gap-2 flex-wrap">
				<div className="min-w-0">
					<div className="flex items-center gap-1.5">
						<Typography variant="subtitle2" className="font-bold">
							{title}
						</Typography>
						{info && <InfoTip title={info} />}
					</div>
					{subtitle && (
						<Typography variant="caption" color="text.secondary" component="div">
							{subtitle}
						</Typography>
					)}
				</div>
				{(action || exportRows) && (
					<div className="flex items-center gap-1 flex-wrap">
						{action}
						{exportRows && (
							<span className="inline-flex transition-opacity [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
								<ExportMenu chartRef={ref} getTable={() => ({ title: exportTitle, ...exportRows() })} />
							</span>
						)}
					</div>
				)}
			</div>
			<div ref={ref} className="flex flex-col gap-3 min-w-0">
				{children}
			</div>
		</Paper>
	);
}

/**
 * Indicador: rótulo (com "i" opcional), o número em destaque e uma linha curta de contexto.
 * `delta` é a variação compacta (use `<Delta>`), `progress` desenha a barra de meta.
 * `size="sm"` é para indicadores dentro de um cartão; o padrão é o cartão solto no topo da página.
 */
export function Kpi({
	label,
	value,
	info,
	hint,
	delta,
	progress,
	tone,
	to,
	size = "md",
}: {
	label: ReactNode;
	value: ReactNode;
	info?: ReactNode;
	hint?: ReactNode;
	delta?: ReactNode;
	progress?: { value: number; goal: number };
	tone?: string;
	to?: string;
	size?: "md" | "sm";
}) {
	const body = (
		<>
			<div className="flex items-center gap-1 min-w-0">
				<Typography variant="caption" color="text.secondary" fontWeight={500} noWrap>
					{label}
				</Typography>
				{info && <InfoTip title={info} size={12} />}
			</div>
			<Typography
				className={`${size === "sm" ? "text-lg" : "text-2xl"} font-bold tabular-nums tracking-tight leading-tight`}
				color={tone}
				component="div"
			>
				{value}
			</Typography>
			{progress && progress.goal > 0 && <GoalProgress value={progress.value} goal={progress.goal} />}
			{(delta || hint) && (
				<div className="flex items-center gap-x-2 gap-y-0.5 flex-wrap min-h-4 text-xs">
					{delta}
					{hint && (
						<Typography variant="caption" color="text.secondary" component="span">
							{hint}
						</Typography>
					)}
				</div>
			)}
		</>
	);
	const cls = `rounded-xl ${size === "sm" ? "p-3" : "p-4"} flex flex-col gap-1 min-w-0`;
	if (to)
		return (
			<Paper
				variant="outlined"
				component={Link}
				to={to}
				className={cls}
				sx={{ "&:hover": { borderColor: "text.disabled" } }}
			>
				{body}
			</Paper>
		);
	return (
		<Paper variant="outlined" className={cls}>
			{body}
		</Paper>
	);
}

/** Barra de meta com o % ao lado. */
export function GoalProgress({ value, goal }: { value: number; goal: number }) {
	const ratio = goal > 0 ? value / goal : 0;
	return (
		<div className="flex items-center gap-2 min-w-32">
			<LinearProgress
				variant="determinate"
				value={Math.min(100, ratio * 100)}
				color={ratio >= 1 ? "success" : "primary"}
				className="flex-1"
				sx={{ height: 6, borderRadius: 3 }}
				aria-label={`${formatPercent(ratio)} da meta`}
			/>
			<Typography variant="caption" className="w-10 text-right tabular-nums">
				{goal > 0 ? formatPercent(ratio) : "-"}
			</Typography>
		</div>
	);
}

/**
 * Variação compacta contra um período de referência: "▲ 12%" em verde ou "▼ 8%" em vermelho.
 * O texto completo (referência e valor anterior) fica no tooltip, para não poluir o cartão.
 */
export function Delta({
	current,
	previous,
	label = "período anterior",
	money,
	lowerIsBetter,
}: {
	current: number;
	previous: number;
	label?: string;
	money?: boolean;
	lowerIsBetter?: boolean;
}) {
	const fmt = (v: number) => (money ? formatCurrency(v) : String(v));
	if (!previous) {
		return (
			<Tooltip title={`Sem base para comparar (${label}: ${fmt(0)})`} placement="top">
				<span className="opacity-60 cursor-default">novo</span>
			</Tooltip>
		);
	}
	const change = (current - previous) / previous;
	const up = change >= 0;
	const good = lowerIsBetter ? !up : up;
	return (
		<Tooltip title={`vs. ${label}: ${fmt(previous)}`} placement="top">
			<span
				className={`inline-flex items-center gap-0.5 font-semibold cursor-default tabular-nums ${good ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}
			>
				{up ? <TrendingUp size={13} strokeWidth={2} /> : <TrendingDown size={13} strokeWidth={2} />}
				{up ? "+" : "-"}
				{formatPercent(Math.abs(change))}
			</span>
		</Tooltip>
	);
}

/**
 * Seção de página de configuração ou formulário. Aqui o `hint` fica escrito embaixo do título, porque
 * orienta o preenchimento; em painéis de números, prefira `info`.
 */
export function Section({
	title,
	hint,
	info,
	action,
	children,
}: {
	title: ReactNode;
	hint?: ReactNode;
	info?: ReactNode;
	action?: ReactNode;
	children: ReactNode;
}) {
	return (
		<Panel title={title} subtitle={hint} info={info} action={action}>
			{children}
		</Panel>
	);
}

/**
 * Grupo de cartões numa página longa (ex.: os itens da lista de requisitos do painel): título de seção
 * com "i" opcional. O "porquê" do grupo vai no `info`, não escrito embaixo do título.
 */
export function Group({ title, info, children }: { title: ReactNode; info?: ReactNode; children: ReactNode }) {
	return (
		<section className="flex flex-col gap-3">
			<div className="flex items-center gap-1.5 border-b border-gray-500/20 pb-1">
				<Typography variant="h6" className="font-bold">
					{title}
				</Typography>
				{info && <InfoTip title={info} />}
			</div>
			{children}
		</section>
	);
}

/** Número em destaque dentro de um cartão (sem borda em volta, para não empilhar bordas). */
export function Figure({
	label,
	value,
	hint,
	info,
	tone,
}: {
	label: ReactNode;
	value: ReactNode;
	hint?: ReactNode;
	info?: ReactNode;
	tone?: string;
}) {
	return (
		<div className="min-w-0 flex flex-col gap-0.5">
			<div className="flex items-center gap-1 min-w-0">
				<Typography variant="caption" color="text.secondary" fontWeight={500} noWrap>
					{label}
				</Typography>
				{info && <InfoTip title={info} size={12} />}
			</div>
			<div
				className="text-2xl font-bold tabular-nums tracking-tight leading-tight"
				style={tone ? { color: tone } : undefined}
			>
				{value}
			</div>
			{hint && (
				<Typography variant="caption" color="text.secondary" component="div">
					{hint}
				</Typography>
			)}
		</div>
	);
}
