import { LoadingContent } from "@/components/feedback/LoadingContent";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { STAGE_META, STAGE_ORDER } from "@/features/leads/constants";
import { useNotify } from "@/hooks/useNotify";
import type { StageProbabilities } from "@/store/api/@types/dashboard.types";
import {
	useGetDashboardGoalsQuery,
	useGetUsersQuery,
	useUpdateDashboardGoalsMutation,
	useUpdateStageProbabilitiesMutation,
} from "@/store/api/hooks";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";

type GoalInput = { sales: string; revenue: string };

/** Metas de vendas e receita nova do mês, por vendedor. Só a gestão abre. */
export function GoalsDialog({ month: initialMonth, onClose }: { month: string; onClose: () => void }) {
	const notify = useNotify();
	const [month, setMonth] = useState(initialMonth);
	const { data: users } = useGetUsersQuery();
	const { data, isFetching } = useGetDashboardGoalsQuery({ month }, { skip: !/^\d{4}-\d{2}$/.test(month) });
	const [save, { isLoading: saving }] = useUpdateDashboardGoalsMutation();
	const [values, setValues] = useState<Record<string, GoalInput>>({});

	useEffect(() => {
		if (!data) return;
		setValues(
			Object.fromEntries(
				data.data.goals.map((g) => [
					g.userId,
					{ sales: g.sales ? String(g.sales) : "", revenue: g.revenue ? String(g.revenue) : "" },
				]),
			),
		);
	}, [data]);

	const people = (users?.data ?? []).filter((u) => u.active && (u.role === "SALES" || values[u.id]));
	const change = (userId: string, patch: Partial<GoalInput>) =>
		setValues((prev) => ({ ...prev, [userId]: { ...(prev[userId] ?? { sales: "", revenue: "" }), ...patch } }));

	const submit = async () => {
		try {
			await save({
				month,
				goals: Object.entries(values).map(([userId, v]) => ({
					userId,
					sales: Number(v.sales) || 0,
					revenue: Number(v.revenue) || 0,
				})),
			}).unwrap();
			notify.success("Metas salvas");
			onClose();
		} catch (error) {
			notify.apiError(error, "Não foi possível salvar as metas");
		}
	};

	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle
				onClose={onClose}
				subtitle="Quantidade de vendas e receita nova (valor mensal) que cada vendedor deve fechar no mês."
			>
				Metas do mês
			</DialogTitle>
			<DialogContent className="space-y-4">
				<TextField
					type="month"
					label="Mês"
					size="small"
					value={month}
					onChange={(e) => setMonth(e.target.value)}
					sx={{ width: 200 }}
					fullWidth={false}
				/>
				{isFetching || !users ? (
					<LoadingContent />
				) : people.length === 0 ? (
					<Typography variant="body2" color="text.secondary">
						Nenhum vendedor ativo.
					</Typography>
				) : (
					<ul className="space-y-2">
						{people.map((u) => (
							<li key={u.id} className="flex items-center gap-3">
								<UserAvatar user={u} size={28} tooltip={false} />
								<Typography variant="body2" fontWeight={500} className="flex-1 truncate">
									{u.name}
								</Typography>
								<TextField
									size="small"
									type="number"
									label="Vendas"
									value={values[u.id]?.sales ?? ""}
									onChange={(e) => change(u.id, { sales: e.target.value })}
									slotProps={{ htmlInput: { min: 0, step: 1 } }}
									sx={{ width: 100 }}
									fullWidth={false}
								/>
								<TextField
									size="small"
									type="number"
									label="Receita/mês"
									value={values[u.id]?.revenue ?? ""}
									onChange={(e) => change(u.id, { revenue: e.target.value })}
									slotProps={{
										htmlInput: { min: 0, step: 50 },
										input: { startAdornment: <InputAdornment position="start">R$</InputAdornment> },
									}}
									sx={{ width: 160 }}
									fullWidth={false}
								/>
							</li>
						))}
					</ul>
				)}
			</DialogContent>
			<DialogActions>
				<Button color="inherit" onClick={onClose}>
					Cancelar
				</Button>
				<Button onClick={submit} disabled={saving || isFetching}>
					Salvar metas
				</Button>
			</DialogActions>
		</Dialog>
	);
}

/** Probabilidade de cada etapa virar venda, usada no pipeline ponderado. Só a gestão abre. */
export function ProbabilitiesDialog({ initial, onClose }: { initial: StageProbabilities; onClose: () => void }) {
	const notify = useNotify();
	const [save, { isLoading }] = useUpdateStageProbabilitiesMutation();
	const [values, setValues] = useState(
		() =>
			Object.fromEntries(STAGE_ORDER.map((s) => [s, String(initial[s])])) as Record<keyof StageProbabilities, string>,
	);
	const invalid = STAGE_ORDER.some((s) => {
		const n = Number(values[s]);
		return values[s] === "" || Number.isNaN(n) || n < 0 || n > 100;
	});

	const submit = async () => {
		try {
			await save(Object.fromEntries(STAGE_ORDER.map((s) => [s, Number(values[s])])) as StageProbabilities).unwrap();
			notify.success("Probabilidades salvas");
			onClose();
		} catch (error) {
			notify.apiError(error, "Não foi possível salvar as probabilidades");
		}
	};

	return (
		<Dialog open onClose={onClose} maxWidth="xs">
			<DialogTitle onClose={onClose} subtitle="Chance de um lead em aberto em cada etapa virar venda.">
				Probabilidade por etapa
			</DialogTitle>
			<DialogContent className="space-y-3">
				{STAGE_ORDER.map((s) => (
					<div key={s} className="flex items-center gap-3">
						<Typography variant="body2" className="flex-1">
							{STAGE_META[s].label}
						</Typography>
						<TextField
							size="small"
							type="number"
							value={values[s]}
							onChange={(e) => setValues({ ...values, [s]: e.target.value })}
							slotProps={{
								htmlInput: { min: 0, max: 100, step: 5, "aria-label": `Probabilidade de ${STAGE_META[s].label}` },
								input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
							}}
							sx={{ width: 120 }}
							fullWidth={false}
						/>
					</div>
				))}
			</DialogContent>
			<DialogActions>
				<Button color="inherit" onClick={onClose}>
					Cancelar
				</Button>
				<Button onClick={submit} disabled={isLoading || invalid}>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}
