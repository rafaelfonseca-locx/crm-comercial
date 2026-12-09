import { STAGE_META } from "@/features/deals/constants";
import type { DealStage, ProbabilitySummary, StageMoney } from "@/store/api/types";
import { formatCurrency, formatPercent } from "@/utils/formatters";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import Slider from "@mui/material/Slider";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

type Row = { stage: DealStage; amount: number; chance: number };

/**
 * Simulador de negócio: parte do pipeline em andamento e da chance de cada etapa, e deixa mexer no valor e na
 * chance de cada etapa e somar negócios novos, para ver quanto dá e quanto falta para a meta.
 * Nada é gravado: é só para planejar.
 */
export function ForecastSimulator({
	stages,
	probabilities,
	goal,
	goalLabel = "Meta do mês",
}: {
	stages: StageMoney[];
	probabilities: ProbabilitySummary;
	goal?: number;
	goalLabel?: string;
}) {
	const initial = useMemo<Row[]>(
		() => stages.map((s) => ({ stage: s.stage, amount: s.amount, chance: probabilities.values[s.stage] ?? 0 })),
		[stages, probabilities],
	);
	const avgTicket = useMemo(() => {
		const count = stages.reduce((a, s) => a + s.count, 0);
		return count ? stages.reduce((a, s) => a + s.amount, 0) / count : 0;
	}, [stages]);
	const [rows, setRows] = useState(initial);
	const [newDeals, setNewDeals] = useState(0);
	const [newTicket, setNewTicket] = useState(Math.round(avgTicket));
	const [newChance, setNewChance] = useState(probabilities.values.NEW_LEAD ?? 5);
	useEffect(() => setRows(initial), [initial]);
	useEffect(() => setNewTicket(Math.round(avgTicket)), [avgTicket]);

	const pipeline = rows.reduce((a, r) => a + (r.amount * r.chance) / 100, 0);
	const extra = (newDeals * newTicket * newChance) / 100;
	const result = pipeline + extra;
	const gap = goal ? goal - result : 0;
	const changed =
		newDeals > 0 || rows.some((r, i) => r.amount !== initial[i]?.amount || r.chance !== initial[i]?.chance);
	const update = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

	return (
		<div className="flex flex-col gap-3">
			<div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
				<div>
					<Typography variant="caption" color="text.secondary" className="uppercase tracking-wide">
						Resultado simulado
					</Typography>
					<Typography variant="h5" className="font-bold">
						{formatCurrency(result)}
					</Typography>
				</div>
				{!!goal && (
					<div>
						<Typography variant="caption" color="text.secondary" className="uppercase tracking-wide">
							{goalLabel}
						</Typography>
						<Typography variant="h5" className="font-bold">
							{formatCurrency(goal)}
						</Typography>
					</div>
				)}
				{!!goal && (
					<div>
						<Typography variant="caption" color="text.secondary" className="uppercase tracking-wide">
							{gap > 0 ? "Falta para a meta" : "Acima da meta"}
						</Typography>
						<Typography variant="h5" className="font-bold" color={gap > 0 ? "error.main" : "success.main"}>
							{formatCurrency(Math.abs(gap))}
						</Typography>
						{gap > 0 && newTicket > 0 && newChance > 0 && (
							<Typography variant="caption" color="text.secondary">
								≈ {Math.ceil(gap / ((newTicket * newChance) / 100))} negócio(s) novo(s) com esse ticket e essa chance
							</Typography>
						)}
					</div>
				)}
			</div>
			<div className="overflow-x-auto">
				<div className="grid grid-cols-[minmax(120px,150px)_minmax(150px,180px)_minmax(160px,1fr)_auto] gap-x-4 gap-y-2 items-center text-sm min-w-[620px]">
					<span className="text-xs opacity-70">Etapa</span>
					<span className="text-xs opacity-70">Valor em andamento (R$)</span>
					<span className="text-xs opacity-70">Chance de fechar</span>
					<span className="text-xs opacity-70 text-right">Resultado</span>
					{rows.map((r, i) => (
						<div key={r.stage} className="contents">
							<span>{STAGE_META[r.stage].label}</span>
							<TextField
								size="small"
								type="number"
								value={r.amount}
								onChange={(e) => update(i, { amount: Math.max(0, Number(e.target.value) || 0) })}
								slotProps={{
									htmlInput: { min: 0, step: 1000, "aria-label": `Valor ${STAGE_META[r.stage].label}` },
									input: { startAdornment: <InputAdornment position="start">R$</InputAdornment> },
								}}
							/>
							<div className="flex items-center gap-3 pr-2">
								<Slider
									size="small"
									value={r.chance}
									min={0}
									max={100}
									onChange={(_e, v) => update(i, { chance: v as number })}
									aria-label={`Chance ${STAGE_META[r.stage].label}`}
								/>
								<span className="w-10 text-right tabular-nums">{r.chance}%</span>
							</div>
							<span className="text-right tabular-nums font-semibold">
								{formatCurrency((r.amount * r.chance) / 100)}
							</span>
						</div>
					))}
					<span className="font-semibold">Negócios novos</span>
					<div className="flex gap-2">
						<TextField
							size="small"
							type="number"
							value={newDeals}
							onChange={(e) => setNewDeals(Math.max(0, Number(e.target.value) || 0))}
							className="w-20"
							slotProps={{ htmlInput: { min: 0, "aria-label": "Quantidade de negócios novos" } }}
						/>
						<TextField
							size="small"
							type="number"
							value={newTicket}
							onChange={(e) => setNewTicket(Math.max(0, Number(e.target.value) || 0))}
							slotProps={{
								htmlInput: { min: 0, step: 1000, "aria-label": "Ticket dos negócios novos" },
								input: { startAdornment: <InputAdornment position="start">R$</InputAdornment> },
							}}
						/>
					</div>
					<div className="flex items-center gap-3 pr-2">
						<Slider
							size="small"
							value={newChance}
							min={0}
							max={100}
							onChange={(_e, v) => setNewChance(v as number)}
							aria-label="Chance dos negócios novos"
						/>
						<span className="w-10 text-right tabular-nums">{newChance}%</span>
					</div>
					<span className="text-right tabular-nums font-semibold">{formatCurrency(extra)}</span>
				</div>
			</div>
			<div className="flex items-center justify-between gap-2 flex-wrap">
				<Typography variant="caption" color="text.secondary">
					Começa com o pipeline de hoje e a chance{" "}
					{probabilities.usesDefaults ? "genérica (ainda não é a taxa real da LocX)" : "em uso"} de cada etapa. Mexa nos
					valores para simular cenários; nada é gravado. Ticket sugerido: média do pipeline ({formatCurrency(avgTicket)}
					); chance total do pipeline hoje:{" "}
					{formatPercent(
						rows.reduce((a, r) => a + r.amount, 0) ? pipeline / rows.reduce((a, r) => a + r.amount, 0) : 0,
					)}
					.
				</Typography>
				{changed && (
					<Button
						size="small"
						variant="text"
						startIcon={<RotateCcw size={14} />}
						onClick={() => {
							setRows(initial);
							setNewDeals(0);
							setNewTicket(Math.round(avgTicket));
							setNewChance(probabilities.values.NEW_LEAD ?? 5);
						}}
					>
						Voltar ao pipeline real
					</Button>
				)}
			</div>
		</div>
	);
}
