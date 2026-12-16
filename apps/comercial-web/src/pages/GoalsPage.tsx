import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { STAGE_META, STAGE_ORDER } from "@/features/deals/constants";
import { InvestmentsCard } from "@/features/investments/InvestmentsCard";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import {
	useGetGoalsQuery,
	useGetServicesQuery,
	useGetStageProbabilitiesQuery,
	useGetUsersQuery,
	useSaveGoalsMutation,
	useSaveStageProbabilitiesMutation,
} from "@/store/api/endpoints";
import type { ProbabilityMode, StageProbabilities } from "@/store/api/types";
import { formatCurrency } from "@/utils/formatters";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { ChevronLeft, ChevronRight, Target } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
type Metric = "amount" | "count";
const keyOf = (metric: Metric, month: string, line: string, userId: string, serviceId = 0) =>
	`${metric}|${month}|${line}|${userId}|${serviceId}`;

type Row = { label: string; line: string; userId: string; serviceId?: number };

function GoalTable({
	title,
	rows,
	year,
	metric,
	values,
	onChange,
	editable,
}: {
	title: string;
	rows: Row[];
	year: number;
	metric: Metric;
	values: Record<string, string>;
	onChange: (key: string, value: string) => void;
	editable: boolean;
}) {
	const months = MONTHS.map((_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
	return (
		<Paper variant="outlined" className="p-4 space-y-2">
			<Typography variant="subtitle2" className="font-bold">
				{title}
			</Typography>
			<TableContainer>
				<Table size="small">
					<TableHead>
						<TableRow>
							<TableCell sx={{ minWidth: 160 }} />
							{MONTHS.map((m) => (
								<TableCell key={m} align="center">
									{m}
								</TableCell>
							))}
							<TableCell align="right">Ano</TableCell>
						</TableRow>
					</TableHead>
					<TableBody>
						{rows.map((row) => {
							const total = months.reduce(
								(acc, m) => acc + (Number(values[keyOf(metric, m, row.line, row.userId, row.serviceId)]) || 0),
								0,
							);
							return (
								<TableRow key={`${row.line}-${row.userId}-${row.serviceId ?? 0}`}>
									<TableCell className="font-semibold">{row.label}</TableCell>
									{months.map((m) => {
										const key = keyOf(metric, m, row.line, row.userId, row.serviceId);
										return (
											<TableCell key={m} sx={{ px: 0.5 }}>
												<TextField
													size="small"
													type="number"
													value={values[key] ?? ""}
													disabled={!editable}
													onChange={(e) => onChange(key, e.target.value)}
													sx={{ width: metric === "amount" ? 104 : 72 }}
													slotProps={{
														htmlInput: {
															min: 0,
															step: metric === "amount" ? 1000 : 1,
															"aria-label": `${row.label} ${m}`,
														},
														input:
															metric === "amount"
																? { startAdornment: <InputAdornment position="start">R$</InputAdornment> }
																: undefined,
													}}
												/>
											</TableCell>
										);
									})}
									<TableCell align="right" className="font-semibold whitespace-nowrap">
										{metric === "amount" ? formatCurrency(total) : `${total} negócio(s)`}
									</TableCell>
								</TableRow>
							);
						})}
					</TableBody>
				</Table>
			</TableContainer>
		</Paper>
	);
}

const ORIGIN_LABELS: Record<ProbabilityMode, string> = {
	historical: "Histórico do time",
	custom: "Definido pela gestão",
	default: "Padrão de mercado",
};

/**
 * Chance de fechar por etapa. Mostra lado a lado o número genérico, a taxa real dos negócios já encerrados
 * e o que está em uso, para ninguém tomar o número genérico por dado da casa.
 */
function ProbabilitiesCard({ editable }: { editable: boolean }) {
	const notify = useNotify();
	const { data } = useGetStageProbabilitiesQuery();
	const [save, { isLoading }] = useSaveStageProbabilitiesMutation();
	const [mode, setMode] = useState<ProbabilityMode>("historical");
	const [values, setValues] = useState<StageProbabilities | null>(null);
	const info = data?.data;
	useEffect(() => {
		if (!info) return;
		setMode(info.mode);
		setValues(info.values);
	}, [info]);
	if (!info || !values) return null;
	const enoughHistory = info.history.filter((h) => h.closed >= info.minSamples).length;
	return (
		<Paper variant="outlined" className="p-4 space-y-3">
			<Typography variant="subtitle2" className="font-bold">
				Chance de fechar por etapa (previsão ponderada)
			</Typography>
			<Typography variant="body2" color="text.secondary">
				A previsão ponderada é o valor do negócio multiplicado pela chance de fechar da etapa em que ele está.
			</Typography>
			{info.usesDefaults && (
				<Alert severity="warning">
					{info.mode === "default"
						? "Hoje a previsão usa números genéricos de mercado, que não vêm dos dados da LocX. Use o histórico real ou defina os números da equipe."
						: `Algumas etapas ainda usam o número genérico porque têm menos de ${info.minSamples} negócios encerrados nos últimos ${info.historyMonths} meses.`}
				</Alert>
			)}
			<TextField
				select
				size="small"
				label="De onde vem a chance"
				value={mode}
				disabled={!editable}
				onChange={(e) => setMode(e.target.value as ProbabilityMode)}
				className="w-full md:w-96"
			>
				<MenuItem value="historical">Histórico do time: negócios já encerrados (recomendado)</MenuItem>
				<MenuItem value="custom">Definir os números manualmente</MenuItem>
				<MenuItem value="default">Padrão de mercado (não vem dos dados da LocX)</MenuItem>
			</TextField>
			<TableContainer>
				<Table size="small">
					<TableHead>
						<TableRow>
							<TableCell>Etapa</TableCell>
							<TableCell align="right">Histórico do time</TableCell>
							<TableCell align="right">Padrão de mercado</TableCell>
							<TableCell align="right">Em uso</TableCell>
						</TableRow>
					</TableHead>
					<TableBody>
						{STAGE_ORDER.map((stage) => {
							const h = info.history.find((r) => r.stage === stage);
							return (
								<TableRow key={stage}>
									<TableCell>{STAGE_META[stage].label}</TableCell>
									<TableCell align="right">
										{h?.rate == null ? (
											"Sem dados"
										) : (
											<span>
												<b>{h.rate}%</b>{" "}
												<Typography variant="caption" color="text.secondary">
													({h.won} de {h.closed} ganhos)
												</Typography>
											</span>
										)}
									</TableCell>
									<TableCell align="right">{info.defaults[stage]}%</TableCell>
									<TableCell align="right">
										{mode === "custom" ? (
											<TextField
												size="small"
												type="number"
												value={values[stage]}
												disabled={!editable}
												onChange={(e) => setValues({ ...values, [stage]: Number(e.target.value) })}
												sx={{ width: 96 }}
												slotProps={{
													htmlInput: { min: 0, max: 100, "aria-label": STAGE_META[stage].label },
													input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
												}}
											/>
										) : (
											<span>
												<b>{info.values[stage]}%</b>{" "}
												<Typography
													variant="caption"
													color={info.origin[stage] === "default" ? "warning.main" : "text.secondary"}
												>
													{ORIGIN_LABELS[info.origin[stage]]}
												</Typography>
											</span>
										)}
									</TableCell>
								</TableRow>
							);
						})}
					</TableBody>
				</Table>
			</TableContainer>
			<Typography variant="caption" color="text.secondary" component="p">
				Histórico: dos negócios ganhos ou declinados nos últimos {info.historyMonths} meses que chegaram à etapa,
				quantos foram ganhos. A etapa precisa de pelo menos {info.minSamples} negócios encerrados ({enoughHistory} de{" "}
				{STAGE_ORDER.length} etapas têm hoje); as demais usam o número genérico até ter dados.
			</Typography>
			{editable && (
				<Button
					size="small"
					loading={isLoading}
					onClick={async () => {
						try {
							await save({ mode, ...(mode === "custom" ? { values } : {}) }).unwrap();
							notify.success("Chances atualizadas");
						} catch (err) {
							notify.apiError(err);
						}
					}}
				>
					Salvar
				</Button>
			)}
		</Paper>
	);
}

export function GoalsPage() {
	const notify = useNotify();
	const { isManager } = useAuth();
	const [year, setYear] = useState(new Date().getFullYear() + (new Date().getMonth() === 11 ? 1 : 0));
	const [metric, setMetric] = useState<Metric>("amount");
	const { data, isLoading } = useGetGoalsQuery(year);
	const { data: services } = useGetServicesQuery();
	const { data: users } = useGetUsersQuery();
	const [save, { isLoading: saving }] = useSaveGoalsMutation();
	const [values, setValues] = useState<Record<string, string>>({});
	const [dirty, setDirty] = useState<Set<string>>(new Set());

	const original = useMemo(
		() =>
			Object.fromEntries(
				(data?.data.goals ?? []).flatMap((g) => {
					const month = g.month.slice(0, 7);
					return [
						[keyOf("amount", month, g.line, g.userId, g.serviceId), g.amount ? String(g.amount) : ""],
						[keyOf("count", month, g.line, g.userId, g.serviceId), g.count ? String(g.count) : ""],
					];
				}),
			),
		[data],
	);
	useEffect(() => {
		setValues(original);
		setDirty(new Set());
	}, [original]);

	const lineRows: Row[] = [
		{ label: "Total da empresa", line: "", userId: "" },
		...(services?.data.lines ?? []).map((line) => ({ label: line, line, userId: "" })),
	];
	const serviceRows: Row[] = (services?.data.services ?? [])
		.filter((sv) => sv.active)
		.map((sv) => ({ label: sv.name, line: "", userId: "", serviceId: sv.id }));
	const userRows: Row[] = (users?.data ?? [])
		.filter((u) => ["EXECUTIVE", "SDR", "MANAGER", "DIRECTOR"].includes(u.role))
		.map((u) => ({ label: u.name, line: "", userId: u.id }));

	const handleChange = (key: string, value: string) => {
		setValues((v) => ({ ...v, [key]: value }));
		setDirty((d) => new Set(d).add(key));
	};

	const handleSave = async () => {
		// Uma meta por mês/linha/executivo, com o valor e/ou a quantidade alterados
		const cells = new Map<
			string,
			{
				month: string;
				line: string;
				userId: string;
				serviceId: number;
				amount?: number | null;
				count?: number | null;
			}
		>();
		for (const key of dirty) {
			const [m, month, line, userId, serviceId] = key.split("|");
			const cellKey = `${month}|${line}|${userId}|${serviceId}`;
			const cell = cells.get(cellKey) ?? { month, line, userId, serviceId: Number(serviceId) || 0 };
			cell[m as Metric] = values[key] ? Number(values[key]) : null;
			cells.set(cellKey, cell);
		}
		try {
			await save({ items: [...cells.values()] }).unwrap();
			notify.success("Metas salvas");
		} catch (err) {
			notify.apiError(err);
		}
	};
	const unit = metric === "amount" ? "R$" : "nº de negócios ganhos";

	return (
		<PageSimple
			header={
				<PageHeader>
					<PageTitle
						title="Metas"
						icon={<Target size={18} />}
						subInfo="Meta mensal em reais e em quantidade de negócios, por linha, por serviço e por executivo"
					/>
					<div className="flex items-center gap-2">
						<IconButton aria-label="Ano anterior" onClick={() => setYear(year - 1)}>
							<ChevronLeft size={18} />
						</IconButton>
						<Typography className="font-bold">{year}</Typography>
						<IconButton aria-label="Próximo ano" onClick={() => setYear(year + 1)}>
							<ChevronRight size={18} />
						</IconButton>
						{isManager && (
							<Button onClick={handleSave} loading={saving} disabled={dirty.size === 0}>
								Salvar metas
							</Button>
						)}
					</div>
				</PageHeader>
			}
			content={
				isLoading ? (
					<LoadingContent />
				) : (
					<div className="space-y-4">
						<Tabs value={metric} onChange={(_e, v: Metric) => setMetric(v)}>
							<Tab value="amount" label="Meta em R$" />
							<Tab value="count" label="Meta em nº de negócios" />
						</Tabs>
						<GoalTable
							title={`Por linha de serviço (${unit})`}
							rows={lineRows}
							year={year}
							metric={metric}
							values={values}
							onChange={handleChange}
							editable={isManager}
						/>
						<GoalTable
							title={`Por serviço (${unit})`}
							rows={serviceRows}
							year={year}
							metric={metric}
							values={values}
							onChange={handleChange}
							editable={isManager}
						/>
						<GoalTable
							title={`Por executivo (${unit})`}
							rows={userRows}
							year={year}
							metric={metric}
							values={values}
							onChange={handleChange}
							editable={isManager}
						/>
						<ProbabilitiesCard editable={isManager} />
						{isManager && <InvestmentsCard year={year} />}
					</div>
				)
			}
		/>
	);
}
