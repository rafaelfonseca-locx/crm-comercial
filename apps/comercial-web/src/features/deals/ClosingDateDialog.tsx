import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useNotify } from "@/hooks/useNotify";
import { apiService } from "@/store/api/apiService";
import { useSetDealStatusMutation } from "@/store/api/endpoints";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useState } from "react";

/** Hoje no fuso de São Paulo, no formato do input date (AAAA-MM-DD). */
export const todayLocal = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

const closingApi = apiService.injectEndpoints({
	endpoints: (build) => ({
		setClosingDate: build.mutation<unknown, { id: number; closedOn: string }>({
			query: ({ id, closedOn }) => ({ url: `/deals/${id}/closing-date`, method: "PATCH", body: { closedOn } }),
			invalidatesTags: ["Deal", "Activity", "Dashboard", "Goal"],
		}),
	}),
});
export const { useSetClosingDateMutation } = closingApi;

/**
 * Ganho com data de fechamento e registro de handoff para a operação: escopo vendido, prazo prometido,
 * success fee estimado, condições especiais e responsável pela entrega. Metas e painéis usam a data;
 * o handoff permite medir prometido x entregue depois.
 */
export function WinDialog({
	dealId,
	subtitle,
	onClose,
	defaults,
}: {
	dealId: number;
	subtitle: string;
	onClose: () => void;
	defaults?: { successFee?: number; conditions?: string | null };
}) {
	const notify = useNotify();
	const [day, setDay] = useState(todayLocal());
	const [handoff, setHandoff] = useState({
		scope: "",
		promisedAt: "",
		successFeeEstimate: defaults?.successFee ? String(Math.round(defaults.successFee)) : "",
		specialConditions: defaults?.conditions ?? "",
		deliveryOwner: "",
	});
	const [setStatus, { isLoading }] = useSetDealStatusMutation();
	const max = todayLocal();
	const invalid = !day || day > max;
	const set = (key: keyof typeof handoff, value: string) => setHandoff({ ...handoff, [key]: value });
	const missing = [
		handoff.scope.trim().length < 3 && "escopo vendido",
		!handoff.promisedAt && "prazo prometido",
		handoff.deliveryOwner.trim().length < 2 && "responsável pela entrega",
	].filter(Boolean);
	const confirm = async () => {
		try {
			await setStatus({
				id: dealId,
				status: "WON",
				closedOn: day,
				handoff: {
					scope: handoff.scope.trim(),
					promisedAt: handoff.promisedAt,
					successFeeEstimate: Number(handoff.successFeeEstimate.replace(",", ".")) || 0,
					specialConditions: handoff.specialConditions.trim() || null,
					deliveryOwner: handoff.deliveryOwner.trim(),
				},
			}).unwrap();
			notify.success("Negócio ganho! Passagem para a operação registrada.");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose} subtitle={subtitle}>
				Marcar como ganho
			</DialogTitle>
			<DialogContent className="space-y-3">
				<TextField
					type="date"
					label="Data de fechamento"
					value={day}
					onChange={(e) => setDay(e.target.value)}
					size="small"
					fullWidth
					error={invalid}
					helperText={invalid ? "A data não pode ser futura" : "Use a data em que o cliente fechou, se não foi hoje."}
					slotProps={{ inputLabel: { shrink: true }, htmlInput: { max } }}
				/>
				<Typography variant="subtitle2" className="font-bold pt-1">
					Passagem para a operação
				</Typography>
				<Typography variant="body2" color="text.secondary">
					O que foi prometido ao cliente. A operação usa para entregar e o painel compara prometido x entregue.
				</Typography>
				<TextField
					label="Escopo vendido"
					value={handoff.scope}
					onChange={(e) => set("scope", e.target.value)}
					size="small"
					fullWidth
					multiline
					minRows={3}
					placeholder="O que será entregue, quantidades, entregáveis"
				/>
				<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
					<TextField
						type="date"
						label="Prazo prometido"
						value={handoff.promisedAt}
						onChange={(e) => set("promisedAt", e.target.value)}
						size="small"
						fullWidth
						slotProps={{ inputLabel: { shrink: true } }}
					/>
					<TextField
						label="Responsável pela entrega"
						value={handoff.deliveryOwner}
						onChange={(e) => set("deliveryOwner", e.target.value)}
						size="small"
						fullWidth
					/>
					<TextField
						label="Success fee estimado (R$)"
						value={handoff.successFeeEstimate}
						onChange={(e) => set("successFeeEstimate", e.target.value)}
						size="small"
						fullWidth
						inputMode="decimal"
						helperText="Potencial, não receita certa. Deixe 0 se não houver."
					/>
				</div>
				<TextField
					label="Condições especiais (opcional)"
					value={handoff.specialConditions}
					onChange={(e) => set("specialConditions", e.target.value)}
					size="small"
					fullWidth
					multiline
					minRows={2}
					placeholder="Descontos, prazos de pagamento, exceções combinadas"
				/>
			</DialogContent>
			<DialogActions>
				{missing.length > 0 && (
					<Typography variant="caption" color="text.secondary" className="mr-auto">
						Falta: {missing.join(", ")}
					</Typography>
				)}
				<Button onClick={onClose}>Cancelar</Button>
				<Button
					variant="contained"
					color="success"
					onClick={confirm}
					disabled={invalid || isLoading || missing.length > 0}
				>
					Ganhamos
				</Button>
			</DialogActions>
		</Dialog>
	);
}

/** Gestores corrigem a data de fechamento de um negócio já fechado. */
export function EditClosingDateDialog({
	dealId,
	current,
	onClose,
}: { dealId: number; current: string | null; onClose: () => void }) {
	const notify = useNotify();
	const [day, setDay] = useState(
		current
			? new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(current))
			: todayLocal(),
	);
	const [save, { isLoading }] = useSetClosingDateMutation();
	const max = todayLocal();
	const invalid = !day || day > max;
	const confirm = async () => {
		try {
			await save({ id: dealId, closedOn: day }).unwrap();
			notify.success("Data de fechamento atualizada");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="xs">
			<DialogTitle onClose={onClose}>Corrigir data de fechamento</DialogTitle>
			<DialogContent className="space-y-2">
				<TextField
					type="date"
					label="Data de fechamento"
					value={day}
					onChange={(e) => setDay(e.target.value)}
					size="small"
					fullWidth
					error={invalid}
					helperText={invalid ? "A data não pode ser futura" : undefined}
					slotProps={{ inputLabel: { shrink: true }, htmlInput: { max } }}
				/>
				<Typography variant="caption" color="text.secondary" component="p">
					Metas, painéis e relatórios passam a contar o negócio nesta data. A mudança fica no histórico.
				</Typography>
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose}>Cancelar</Button>
				<Button variant="contained" onClick={confirm} disabled={invalid || isLoading}>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}
