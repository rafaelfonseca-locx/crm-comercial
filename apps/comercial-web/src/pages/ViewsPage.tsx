import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { SimpleSelect } from "@/features/deals/components";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { useGetServicesQuery, useGetUsersQuery } from "@/store/api/endpoints";
import {
	useDeleteViewMutation,
	useGetSavedViewsQuery,
	useGetViewOptionsQuery,
	useRunViewQuery,
	useSaveViewMutation,
} from "@/store/api/growthApi";
import type { SavedView, ViewConfig, ViewGroup } from "@/store/api/types";
import { formatCompactCurrency, formatCurrency, formatPercent } from "@/utils/formatters";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { ChartColumn, Pin, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

const SUBJECT_LABELS: Record<string, string> = {
	deals: "Negócios",
	meetings: "Reuniões",
	tasks: "Tarefas",
	contracts: "Contratos",
	companies: "Empresas",
};
const MEASURE_LABELS: Record<string, string> = {
	count: "Quantidade",
	amount: "Valor",
	weighted: "Valor ponderado",
	avgDays: "Média de dias",
	conversion: "Taxa de ganho",
};
const GROUP_LABELS: Record<string, string> = {
	none: "Sem agrupar",
	service: "Serviço",
	line: "Linha",
	owner: "Responsável",
	stage: "Etapa",
	status: "Situação",
	temperature: "Farol",
	segment: "Segmento",
	source: "Origem",
	month: "Mês",
	customerType: "Novo ou retomada",
	franchisee: "Franqueado",
	contractStage: "Etapa do contrato",
	meetingKind: "Tipo de reunião",
	meetingChannel: "Online ou presencial",
	health: "Saúde do cliente",
	taskState: "Situação da tarefa",
};
const CHART_LABELS: Record<string, string> = {
	number: "Número",
	bars: "Barras",
	line: "Linha",
	funnel: "Funil",
	table: "Tabela",
};
const DATE_LABELS: Record<string, string> = {
	createdAt: "Data de criação",
	wonAt: "Data do ganho",
	closedAt: "Data de fechamento",
	expectedMonth: "Mês previsto",
};
const opts = (labels: Record<string, string>, keys?: string[]) =>
	(keys ?? Object.keys(labels)).map((k) => ({ value: k, label: labels[k] ?? k }));

const DEFAULT: ViewConfig = {
	subject: "deals",
	measure: "amount",
	groupBy: "service",
	chart: "bars",
	dateField: "createdAt",
	period: { lastDays: 90 },
	filters: {},
};

function formatValue(value: number, measure: string) {
	if (measure === "amount" || measure === "weighted") return formatCompactCurrency(value);
	if (measure === "conversion") return formatPercent(value);
	if (measure === "avgDays") return `${value.toFixed(1)} d`;
	return String(Math.round(value * 100) / 100);
}

function Chart({
	groups,
	config,
	onDrill,
}: { groups: ViewGroup[]; config: ViewConfig; onDrill: (key: string) => void }) {
	const max = Math.max(1, ...groups.map((g) => g.value));
	if (config.chart === "table")
		return (
			<table className="w-full text-sm">
				<thead>
					<tr className="text-left opacity-70">
						<th className="py-1">{GROUP_LABELS[config.groupBy]}</th>
						<th className="py-1 text-right">Registros</th>
						<th className="py-1 text-right">{MEASURE_LABELS[config.measure]}</th>
					</tr>
				</thead>
				<tbody>
					{groups.map((g) => (
						<tr key={g.key} className="border-t border-gray-500/15 hover:bg-gray-500/5">
							<td className="py-1">
								<button type="button" className="hover:underline text-left" onClick={() => onDrill(g.key)}>
									{g.label}
								</button>
							</td>
							<td className="py-1 text-right">{g.count}</td>
							<td className="py-1 text-right">{formatValue(g.value, config.measure)}</td>
						</tr>
					))}
				</tbody>
			</table>
		);
	if (config.chart === "line") {
		const w = 600;
		const h = 180;
		const step = groups.length > 1 ? w / (groups.length - 1) : w;
		const points = groups.map((g, i) => `${i * step},${h - (g.value / max) * (h - 10)}`).join(" ");
		return (
			<div>
				<svg viewBox={`-10 0 ${w + 20} ${h + 10}`} className="w-full h-48" role="img" aria-label="Gráfico de linha">
					<polyline points={points} fill="none" stroke="currentColor" strokeWidth={2} className="text-sky-600" />
					{groups.map((g, i) => (
						<circle
							key={g.key}
							cx={i * step}
							cy={h - (g.value / max) * (h - 10)}
							r={4}
							className="fill-sky-600 cursor-pointer"
							// biome-ignore lint/a11y/useSemanticElements: ponto clicável dentro do SVG (não cabe um <button>)
							role="button"
							tabIndex={0}
							onClick={() => onDrill(g.key)}
							onKeyDown={(e) => e.key === "Enter" && onDrill(g.key)}
						>
							<title>{`${g.label}: ${formatValue(g.value, config.measure)}`}</title>
						</circle>
					))}
				</svg>
				<div className="flex justify-between text-xs opacity-70">
					{groups.map((g) => (
						<span key={g.key}>{g.label}</span>
					))}
				</div>
			</div>
		);
	}
	const funnel = config.chart === "funnel";
	return (
		<div className="flex flex-col gap-2">
			{groups.map((g) => (
				<button
					type="button"
					key={g.key}
					onClick={() => onDrill(g.key)}
					className="grid grid-cols-[160px_1fr_auto] items-center gap-3 text-sm text-left hover:opacity-80"
				>
					<span className="truncate">{g.label}</span>
					<div className={`h-6 rounded bg-gray-500/10 overflow-hidden ${funnel ? "flex justify-center" : ""}`}>
						<div className="h-full rounded bg-sky-600" style={{ width: `${(g.value / max) * 100}%` }} />
					</div>
					<span className="whitespace-nowrap">
						{formatValue(g.value, config.measure)} <span className="opacity-60">({g.count})</span>
					</span>
				</button>
			))}
		</div>
	);
}

function DrillDialog({ config, drillKey, onClose }: { config: ViewConfig; drillKey: string; onClose: () => void }) {
	const { data, isLoading } = useRunViewQuery({ config, drillKey });
	const rows = data?.data.drill ?? [];
	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose} subtitle={`${rows.length} registro(s)`}>
				Detalhe
			</DialogTitle>
			<DialogContent>
				{isLoading ? (
					<LoadingContent />
				) : (
					<div className="divide-y divide-gray-500/15">
						{rows.map((r) => (
							<div key={`${r.id}`} className="py-1.5 text-sm flex justify-between gap-2">
								<Link to={r.link} className="hover:underline truncate">
									{r.label}
								</Link>
								{r.amount !== null && <span className="opacity-70">{formatCurrency(r.amount)}</span>}
							</div>
						))}
					</div>
				)}
			</DialogContent>
		</Dialog>
	);
}

/** Visões personalizadas (T28): cada pessoa monta seus gráficos, salva, compartilha e o gestor fixa visões padrão. */
export function ViewsPage() {
	const notify = useNotify();
	const { user, isManager } = useAuth();
	const [config, setConfig] = useState<ViewConfig>(DEFAULT);
	const [current, setCurrent] = useState<SavedView | null>(null);
	const [name, setName] = useState("");
	const [shared, setShared] = useState(false);
	const [pinned, setPinned] = useState(false);
	const [drillKey, setDrillKey] = useState<string | null>(null);
	const { data: options } = useGetViewOptionsQuery();
	const { data: saved } = useGetSavedViewsQuery();
	const { data: users } = useGetUsersQuery(undefined, { skip: !isManager });
	const { data: services } = useGetServicesQuery();
	const { data, isFetching } = useRunViewQuery({ config });
	const [save, { isLoading: saving }] = useSaveViewMutation();
	const [remove] = useDeleteViewMutation();
	const subjectOptions = options?.data[config.subject];
	const result = data?.data;
	const set = (patch: Partial<ViewConfig>) => setConfig((c) => ({ ...c, ...patch }));

	const changeSubject = (subject: string | null) => {
		const next = options?.data[subject ?? "deals"];
		set({
			subject: (subject ?? "deals") as ViewConfig["subject"],
			measure: (next?.measures.includes(config.measure) ? config.measure : "count") as ViewConfig["measure"],
			groupBy: next?.groups.includes(config.groupBy) ? config.groupBy : "none",
		});
	};
	const open = (view: SavedView) => {
		setCurrent(view);
		setConfig({ ...DEFAULT, ...view.config });
		setName(view.name);
		setShared(view.shared);
		setPinned(view.pinned);
	};
	const handleSave = async (asNew: boolean) => {
		try {
			const res = await save({ id: asNew ? undefined : current?.id, name, shared, pinned, config }).unwrap();
			setCurrent({ ...res.data, owner: current?.owner ?? { id: user?.id ?? "", name: user?.name ?? "", color: "" } });
			notify.success("Visão salva");
		} catch (err) {
			notify.apiError(err);
		}
	};
	const handleDelete = async (view: SavedView) => {
		if (!window.confirm(`Excluir a visão "${view.name}"?`)) return;
		try {
			await remove(view.id).unwrap();
			if (current?.id === view.id) setCurrent(null);
		} catch (err) {
			notify.apiError(err);
		}
	};
	const canEdit = !current || current.owner.id === user?.id || isManager;

	return (
		<>
			{drillKey !== null && <DrillDialog config={config} drillKey={drillKey} onClose={() => setDrillKey(null)} />}
			<PageSimple
				header={
					<PageHeader>
						<PageTitle
							title="Visões"
							icon={<ChartColumn size={18} />}
							subInfo="Monte o seu gráfico: escolha o assunto, a medida e como agrupar"
						/>
					</PageHeader>
				}
				content={
					<div className="grid gap-4 grid-cols-1 lg:grid-cols-[260px_1fr]">
						<Paper variant="outlined" className="p-3 space-y-2 h-fit">
							<Typography variant="subtitle2" className="font-bold">
								Visões salvas
							</Typography>
							<Button
								size="small"
								fullWidth
								variant="outlined"
								onClick={() => {
									setCurrent(null);
									setConfig(DEFAULT);
									setName("");
									setShared(false);
									setPinned(false);
								}}
							>
								Nova visão
							</Button>
							{(saved?.data ?? []).length === 0 && (
								<Typography variant="caption" color="text.secondary">
									Nenhuma visão salva ainda.
								</Typography>
							)}
							{(saved?.data ?? []).map((v) => (
								<div
									key={v.id}
									className={`flex items-center justify-between gap-1 rounded px-2 py-1 text-sm cursor-pointer hover:bg-gray-500/10 ${
										current?.id === v.id ? "bg-gray-500/15 font-semibold" : ""
									}`}
								>
									<button type="button" className="text-left truncate flex-1" onClick={() => open(v)}>
										{v.pinned && <Pin size={12} className="inline mr-1" />}
										{v.name}
										<span className="block text-xs opacity-60">
											{v.owner.name}
											{v.shared ? " · compartilhada" : ""}
										</span>
									</button>
									{(v.owner.id === user?.id || isManager) && (
										<button
											type="button"
											aria-label="Excluir visão"
											onClick={() => handleDelete(v)}
											className="opacity-60"
										>
											<Trash2 size={14} />
										</button>
									)}
								</div>
							))}
						</Paper>
						<div className="space-y-4">
							<Paper variant="outlined" className="p-3 grid gap-2 grid-cols-2 md:grid-cols-4 xl:grid-cols-7">
								<SimpleSelect
									label="Assunto"
									value={config.subject}
									onChange={changeSubject}
									options={opts(SUBJECT_LABELS)}
								/>
								<SimpleSelect
									label="Medida"
									value={config.measure}
									onChange={(v) => set({ measure: (v ?? "count") as ViewConfig["measure"] })}
									options={opts(MEASURE_LABELS, subjectOptions?.measures)}
								/>
								<SimpleSelect
									label="Agrupar por"
									value={config.groupBy}
									onChange={(v) => set({ groupBy: v ?? "none" })}
									options={opts(GROUP_LABELS, subjectOptions?.groups)}
								/>
								<SimpleSelect
									label="Gráfico"
									value={config.chart}
									onChange={(v) => set({ chart: (v ?? "bars") as ViewConfig["chart"] })}
									options={opts(CHART_LABELS)}
								/>
								<SimpleSelect
									label="Período por"
									value={config.dateField}
									onChange={(v) => set({ dateField: (v ?? "createdAt") as ViewConfig["dateField"] })}
									options={opts(DATE_LABELS)}
									disabled={config.subject !== "deals"}
								/>
								<SimpleSelect
									label="Período"
									value={config.period.lastDays ? String(config.period.lastDays) : ""}
									onChange={(v) => set({ period: v ? { lastDays: Number(v) } : {} })}
									options={[30, 90, 180, 365, 730].map((n) => ({ value: String(n), label: `Últimos ${n} dias` }))}
									emptyLabel="Todo o período"
								/>
								<SimpleSelect
									label="Serviço"
									value={config.filters.serviceIds?.[0] ? String(config.filters.serviceIds[0]) : null}
									onChange={(v) => set({ filters: { ...config.filters, serviceIds: v ? [Number(v)] : undefined } })}
									options={(services?.data.services ?? []).map((s) => ({ value: String(s.id), label: s.name }))}
									emptyLabel="Todos"
								/>
								{isManager && (
									<SimpleSelect
										label="Responsável"
										value={config.filters.ownerIds?.[0] ?? null}
										onChange={(v) => set({ filters: { ...config.filters, ownerIds: v ? [v] : undefined } })}
										options={(users?.data ?? []).filter((u) => u.active).map((u) => ({ value: u.id, label: u.name }))}
										emptyLabel="Todos"
									/>
								)}
							</Paper>
							<Paper variant="outlined" className="p-4 space-y-3">
								<div className="flex justify-between items-baseline gap-2 flex-wrap">
									<Typography variant="subtitle1" className="font-bold">
										{current?.name ?? "Nova visão"}
									</Typography>
									{result && (
										<button type="button" onClick={() => setDrillKey("all")} className="text-sm hover:underline">
											Total: <b>{formatValue(result.total, config.measure)}</b> em {result.count} registro(s)
										</button>
									)}
								</div>
								{isFetching && !result ? (
									<LoadingContent />
								) : !result || result.count === 0 ? (
									<EmptyState compact title="Nada com esses filtros" />
								) : config.chart === "number" || config.groupBy === "none" ? (
									<button
										type="button"
										onClick={() => setDrillKey("all")}
										className="text-4xl font-bold hover:underline"
									>
										{formatValue(result.total, config.measure)}
									</button>
								) : (
									<Chart groups={result.groups} config={config} onDrill={setDrillKey} />
								)}
								<Typography variant="caption" color="text.secondary" component="p">
									Clique numa barra ou número para ver os registros.
								</Typography>
							</Paper>
							{canEdit && (
								<Paper variant="outlined" className="p-3 flex flex-wrap gap-2 items-center">
									<TextField
										size="small"
										label="Nome da visão"
										value={name}
										onChange={(e) => setName(e.target.value)}
									/>
									<FormControlLabel
										control={<Checkbox size="small" checked={shared} onChange={(e) => setShared(e.target.checked)} />}
										label="Compartilhar com a equipe"
									/>
									{isManager && (
										<FormControlLabel
											control={<Checkbox size="small" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />}
											label={<Chip size="small" label="Visão padrão para todos" />}
										/>
									)}
									<Button variant="contained" onClick={() => handleSave(false)} disabled={saving || !name.trim()}>
										{current ? "Salvar" : "Salvar visão"}
									</Button>
									{current && (
										<Button onClick={() => handleSave(true)} disabled={saving || !name.trim()}>
											Salvar como nova
										</Button>
									)}
								</Paper>
							)}
						</div>
					</div>
				}
			/>
		</>
	);
}
