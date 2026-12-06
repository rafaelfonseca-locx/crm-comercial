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
 * Ganho com data de fechamento: padrão hoje, editável e sem data futura
 * (nem sempre o negócio é marcado no dia em que fechou). Metas e painéis usam essa data.
 */
export function WinDialog({ dealId, subtitle, onClose }: { dealId: number; subtitle: string; onClose: () => void }) {
	const notify = useNotify();
	const [day, setDay] = useState(todayLocal());
	const [setStatus, { isLoading }] = useSetDealStatusMutation();
	const max = todayLocal();
	const invalid = !day || day > max;
	const confirm = async () => {
		try {
			await setStatus({ id: dealId, status: "WON", closedOn: day }).unwrap();
			notify.success("Negócio ganho!");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="xs">
			<DialogTitle onClose={onClose} subtitle={subtitle}>
				Marcar como ganho?
			</DialogTitle>
			<DialogContent className="space-y-2">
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
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose}>Cancelar</Button>
				<Button variant="contained" color="success" onClick={confirm} disabled={invalid || isLoading}>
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
