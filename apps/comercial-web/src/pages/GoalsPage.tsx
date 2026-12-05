import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { STAGE_META, STAGE_ORDER } from "@/features/deals/constants";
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
import type { StageProbabilities } from "@/store/api/types";
import { formatCompactCurrency } from "@/utils/formatters";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { ChevronLeft, ChevronRight, Target } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const keyOf = (month: string, line: string, userId: string) => `${month}|${line}|${userId}`;

type Row = { label: string; line: string; userId: string };

function GoalTable({
	title,
	rows,
	year,
	values,
	onChange,
	editable,
}: {
	title: string;
	rows: Row[];
	year: number;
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
							const total = months.reduce((acc, m) => acc + (Number(values[keyOf(m, row.line, row.userId)]) || 0), 0);
							return (
								<TableRow key={`${row.line}-${row.userId}`}>
									<TableCell className="font-semibold">{row.label}</TableCell>
									{months.map((m) => {
										const key = keyOf(m, row.line, row.userId);
										return (
											<TableCell key={m} sx={{ px: 0.5 }}>
												<TextField
													size="small"
													type="number"
													value={values[key] ?? ""}
													disabled={!editable}
													onChange={(e) => onChange(key, e.target.value)}
													sx={{ width: 96 }}
													slotProps={{ htmlInput: { min: 0, step: 1000, "aria-label": `${row.label} ${m}` } }}
												/>
											</TableCell>
										);
									})}
									<TableCell align="right" className="font-semibold">
										{formatCompactCurrency(total)}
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

function ProbabilitiesCard({ editable }: { editable: boolean }) {
	const notify = useNotify();
	const { data } = useGetStageProbabilitiesQuery();
	const [save, { isLoading }] = useSaveStageProbabilitiesMutation();
	const [values, setValues] = useState<StageProbabilities | null>(null);
	useEffect(() => {
		if (data) setValues(data.data);
	}, [data]);
	if (!values) return null;
	return (
		<Paper variant="outlined" className="p-4 space-y-3">
			<Typography variant="subtitle2" className="font-bold">
				Chance de fechar por etapa
			</Typography>
			<Typography variant="caption" color="text.secondary" component="p">
				Usada na previsão ponderada (valor do negócio x chance da etapa).
			</Typography>
			<div className="grid grid-cols-2 md:grid-cols-5 gap-3">
				{STAGE_ORDER.map((stage) => (
					<TextField
						key={stage}
						size="small"
						type="number"
						label={STAGE_META[stage].label}
						value={values[stage]}
						disabled={!editable}
						onChange={(e) => setValues({ ...values, [stage]: Number(e.target.value) })}
						slotProps={{ input: { endAdornment: <InputAdornment position="end">%</InputAdornment> } }}
					/>
				))}
			</div>
			{editable && (
				<Button
					size="small"
					loading={isLoading}
					onClick={async () => {
						try {
							await save(values).unwrap();
							notify.success("Chances atualizadas");
						} catch (err) {
							notify.apiError(err);
						}
					}}
				>
					Salvar chances
				</Button>
			)}
		</Paper>
	);
}

export function GoalsPage() {
	const notify = useNotify();
	const { isManager } = useAuth();
	const [year, setYear] = useState(new Date().getFullYear() + (new Date().getMonth() === 11 ? 1 : 0));
	const { data, isLoading } = useGetGoalsQuery(year);
	const { data: services } = useGetServicesQuery();
	const { data: users } = useGetUsersQuery();
	const [save, { isLoading: saving }] = useSaveGoalsMutation();
	const [values, setValues] = useState<Record<string, string>>({});
	const [dirty, setDirty] = useState<Set<string>>(new Set());

	const original = useMemo(
		() =>
			Object.fromEntries(
				(data?.data.goals ?? []).map((g) => [keyOf(g.month.slice(0, 7), g.line, g.userId), String(g.amount)]),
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
	const userRows: Row[] = (users?.data ?? [])
		.filter((u) => ["EXECUTIVE", "SDR", "MANAGER", "DIRECTOR"].includes(u.role))
		.map((u) => ({ label: u.name, line: "", userId: u.id }));

	const handleChange = (key: string, value: string) => {
		setValues((v) => ({ ...v, [key]: value }));
		setDirty((d) => new Set(d).add(key));
	};

	const handleSave = async () => {
		const items = [...dirty].map((key) => {
			const [month, line, userId] = key.split("|");
			return { month, line, userId, amount: values[key] ? Number(values[key]) : null };
		});
		try {
			await save({ items }).unwrap();
			notify.success("Metas salvas");
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<PageSimple
			header={
				<PageHeader>
					<PageTitle
						title="Metas"
						icon={<Target size={18} />}
						subInfo="Meta mensal por linha de serviço e por executivo"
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
						<GoalTable
							title="Por linha de serviço (R$)"
							rows={lineRows}
							year={year}
							values={values}
							onChange={handleChange}
							editable={isManager}
						/>
						<GoalTable
							title="Por executivo (R$)"
							rows={userRows}
							year={year}
							values={values}
							onChange={handleChange}
							editable={isManager}
						/>
						<ProbabilitiesCard editable={isManager} />
					</div>
				)
			}
		/>
	);
}
