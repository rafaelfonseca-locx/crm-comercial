import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChartTypeSelect } from "@/features/charts/ChartTypePicker";
import { ExportMenu } from "@/features/charts/ExportMenu";
import { DrillDialog, ViewChart, describeView, useExportRecords } from "@/features/charts/ViewPanel";
import {
	DATE_LABELS,
	GROUP_LABELS,
	MEASURE_LABELS,
	SUBJECT_LABELS,
	formatMeasure,
	viewToTable,
} from "@/features/charts/measures";
import { MyCharts } from "@/features/dashboard/MyCharts";
import { SimpleSelect } from "@/features/deals/components";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useGetServicesQuery, useGetUsersQuery } from "@/store/api/endpoints";
import {
	useDeleteViewMutation,
	useGetSavedViewsQuery,
	useGetViewOptionsQuery,
	useRunViewQuery,
	useSaveViewMutation,
} from "@/store/api/growthApi";
import type { SavedView, ViewConfig } from "@/store/api/types";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { ChartColumn, Pin, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";

const opts = (labels: Record<string, string>, keys?: string[]) =>
	(keys ?? Object.keys(labels)).map((k) => ({ value: k, label: labels[k] ?? k }));

const DEFAULT: ViewConfig = {
	subject: "deals",
	measure: "amount",
	groupBy: "stage",
	breakdownBy: "none",
	chart: "bars",
	dateField: "createdAt",
	period: { lastDays: 90 },
	filters: {},
};

/** Modelos prontos para começar: perguntas comuns da gestão comercial. */
const PRESETS: { label: string; config: Partial<ViewConfig> }[] = [
	{
		label: "Pipeline por etapa",
		config: { measure: "amount", groupBy: "stage", chart: "funnel", filters: { statuses: ["OPEN"] }, period: {} },
	},
	{
		label: "Onde o negócio trava",
		config: {
			measure: "stageDays",
			groupBy: "stage",
			breakdownBy: "owner",
			chart: "heatmap",
			filters: { statuses: ["OPEN"] },
			period: {},
		},
	},
	{
		label: "Vendas por mês e linha",
		config: {
			measure: "wonAmount",
			groupBy: "month",
			breakdownBy: "line",
			chart: "stacked",
			dateField: "wonAt",
			period: { lastDays: 365 },
		},
	},
	{
		label: "Taxa de ganho por executivo",
		config: { measure: "conversion", groupBy: "owner", chart: "hbars", dateField: "closedAt" },
	},
	{
		label: "Motivos de perda",
		config: {
			measure: "count",
			groupBy: "declineReason",
			chart: "donut",
			dateField: "closedAt",
			filters: { statuses: ["DECLINED"] },
		},
	},
	{
		label: "Ciclo de venda por serviço",
		config: { measure: "cycleDays", groupBy: "service", chart: "hbars", dateField: "wonAt", period: { lastDays: 365 } },
	},
];

/** Visões personalizadas (T28): cada pessoa monta seus gráficos, salva, compartilha e o gestor fixa visões padrão. */
export function ViewsPage() {
	const notify = useNotify();
	const { user, isManager } = useAuth();
	const [config, setConfig] = useState<ViewConfig>(DEFAULT);
	const [current, setCurrent] = useState<SavedView | null>(null);
	const [name, setName] = useState("");
	const [shared, setShared] = useState(false);
	const [pinned, setPinned] = useState(false);
	const [drill, setDrill] = useState<{ key: string; series?: string } | null>(null);
	const chartRef = useRef<HTMLDivElement>(null);
	const [params, setParams] = useSearchParams();
	const [tab, setTab] = usePersistentState<"mine" | "build">("comercial.views.tab", "mine");
	const { data: options } = useGetViewOptionsQuery();
	const { data: saved } = useGetSavedViewsQuery();
	const { data: users } = useGetUsersQuery(undefined, { skip: !isManager });
	const { data: services } = useGetServicesQuery();
	const { data, isFetching } = useRunViewQuery({ config: { ...config, chart: "table" } }); // o tipo de gráfico não muda os dados
	const [save, { isLoading: saving }] = useSaveViewMutation();
	const [remove] = useDeleteViewMutation();
	const subjectOptions = options?.data[config.subject];
	const result = data?.data;
	const set = (patch: Partial<ViewConfig>) => setConfig((c) => ({ ...c, ...patch }));
	const title = current?.name ?? (name.trim() || "Nova visão");
	const exportRecords = useExportRecords(config, title);

	// Abrir uma visão pelo link (vindo de "Meus gráficos")
	const openId = params.get("id");
	useEffect(() => {
		const view = openId ? saved?.data.find((v) => v.id === openId) : undefined;
		if (!view) return;
		setCurrent(view);
		setConfig({ ...DEFAULT, ...view.config });
		setName(view.name);
		setShared(view.shared);
		setPinned(view.pinned);
		setTab("build");
		setParams({}, { replace: true });
	}, [openId, saved, setParams, setTab]);

	const changeSubject = (subject: string | null) => {
		const next = options?.data[subject ?? "deals"];
		set({
			subject: (subject ?? "deals") as ViewConfig["subject"],
			measure: (next?.measures.includes(config.measure) ? config.measure : "count") as ViewConfig["measure"],
			groupBy: next?.groups.includes(config.groupBy) ? config.groupBy : "none",
			breakdownBy: next?.groups.includes(config.breakdownBy ?? "none") ? config.breakdownBy : "none",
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
			{drill && <DrillDialog config={config} drill={drill} onClose={() => setDrill(null)} />}
			<PageSimple
				header={
					<PageHeader>
						<PageTitle
							title="Visões"
							icon={<ChartColumn size={18} />}
							subInfo="Seus gráficos salvos e o montador de visões"
						/>
					</PageHeader>
				}
				content={
					<div className="flex flex-col gap-4">
						<Tabs value={tab} onChange={(_e, v: "mine" | "build") => setTab(v)}>
							<Tab value="mine" label="Meus gráficos" />
							<Tab value="build" label="Montar visão" />
						</Tabs>
						{tab === "mine" ? (
							<MyCharts onCreate={() => setTab("build")} />
						) : (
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
									<Paper variant="outlined" className="p-3 grid gap-2 grid-cols-2 md:grid-cols-4 xl:grid-cols-8">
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
											label="Quebrar por"
											value={config.breakdownBy ?? "none"}
											onChange={(v) => set({ breakdownBy: v ?? "none" })}
											options={opts(
												{ ...GROUP_LABELS, none: "Sem segunda dimensão" },
												subjectOptions?.groups.filter((g) => g === "none" || g !== config.groupBy),
											)}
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
												options={(users?.data ?? [])
													.filter((u) => u.active)
													.map((u) => ({ value: u.id, label: u.name }))}
												emptyLabel="Todos"
											/>
										)}
									</Paper>
									<div className="flex flex-wrap gap-1 items-center">
										<Typography variant="caption" color="text.secondary" className="mr-1">
											Modelos prontos:
										</Typography>
										{PRESETS.map((p) => (
											<Chip
												key={p.label}
												size="small"
												variant="outlined"
												label={p.label}
												onClick={() => {
													setCurrent(null);
													setName(p.label);
													setConfig({ ...DEFAULT, ...p.config, filters: { ...DEFAULT.filters, ...p.config.filters } });
												}}
											/>
										))}
									</div>
									<Paper variant="outlined" className="p-4 space-y-3">
										<div className="flex justify-between items-center gap-2 flex-wrap">
											<div>
												<Typography variant="subtitle1" className="font-bold">
													{title}
												</Typography>
												{result && (
													<button
														type="button"
														onClick={() => setDrill({ key: "all" })}
														className="text-sm hover:underline"
													>
														Total: <b>{formatMeasure(result.total, config.measure)}</b> em {result.count} registro(s)
													</button>
												)}
											</div>
											<div className="flex items-center gap-1 flex-wrap">
												<ChartTypeSelect value={config.chart} onChange={(chart) => set({ chart })} />
												{result && (
													<ExportMenu
														chartRef={chartRef}
														subtitle={describeView(config)}
														getTable={() => viewToTable(title, config, result)}
														extra={[{ label: "Registros (Excel)", onClick: exportRecords }]}
													/>
												)}
											</div>
										</div>
										<div ref={chartRef}>
											{isFetching && !result ? (
												<LoadingContent />
											) : !result || result.count === 0 ? (
												<EmptyState compact title="Nada com esses filtros" />
											) : (
												<ViewChart config={config} result={result} onDrill={setDrill} />
											)}
										</div>
										<Typography variant="caption" color="text.secondary" component="p">
											Clique numa barra, fatia ou célula para ver os registros. Salve a visão para colocá-la em Meus
											gráficos.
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
												control={
													<Checkbox size="small" checked={shared} onChange={(e) => setShared(e.target.checked)} />
												}
												label="Compartilhar com a equipe"
											/>
											{isManager && (
												<FormControlLabel
													control={
														<Checkbox size="small" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
													}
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
						)}
					</div>
				}
			/>
		</>
	);
}
