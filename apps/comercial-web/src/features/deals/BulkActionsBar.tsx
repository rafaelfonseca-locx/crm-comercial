import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { useGetUsersQuery } from "@/store/api/endpoints";
import { type BulkDealsInput, useBulkDealsMutation } from "@/store/api/growthApi";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { SimpleSelect, fromMonthInput } from "./components";

type Action = BulkDealsInput["action"];
const TITLES: Record<Action, string> = {
	owner: "Transferir responsável",
	standBy: "Colocar em stand by",
	expectedMonth: "Mudar mês previsto",
	archive: "Arquivar negócios",
	reopen: "Reabrir negócios",
};

/** Barra de ações em lote da lista de negócios (aparece quando há negócios marcados). */
export function BulkActionsBar({ ids, onDone }: { ids: number[]; onDone: () => void }) {
	const { isManager } = useAuth();
	const notify = useNotify();
	const [action, setAction] = useState<Action | null>(null);
	const [ownerId, setOwnerId] = useState<string | null>(null);
	const [month, setMonth] = useState("");
	const [until, setUntil] = useState("");
	const [note, setNote] = useState("");
	const { data: users } = useGetUsersQuery(undefined, { skip: action !== "owner" });
	const [bulk, { isLoading }] = useBulkDealsMutation();
	if (ids.length === 0) return null;

	const close = () => {
		setAction(null);
		setOwnerId(null);
		setMonth("");
		setUntil("");
		setNote("");
	};
	const run = async () => {
		if (!action) return;
		try {
			const result = await bulk({
				ids,
				action,
				ownerId: ownerId ?? undefined,
				expectedMonth: action === "expectedMonth" ? fromMonthInput(month) : undefined,
				until: until || null,
				note: note || null,
			}).unwrap();
			const { done, errors } = result.data;
			if (errors.length) notify.info(`${done} atualizado(s). ${errors.length} com erro: ${errors[0].message}`);
			else notify.success(`${done} negócio(s) atualizado(s)`);
			close();
			onDone();
		} catch (err) {
			notify.apiError(err);
		}
	};
	const disabled = (action === "owner" && !ownerId) || (action === "expectedMonth" && !month);

	return (
		<>
			<Paper variant="outlined" className="px-3 py-2 flex flex-wrap items-center gap-2 mb-3">
				<Typography variant="body2" className="font-semibold mr-2">
					{ids.length} selecionado(s)
				</Typography>
				{isManager && (
					<Button size="small" variant="outlined" onClick={() => setAction("owner")}>
						Transferir
					</Button>
				)}
				<Button size="small" variant="outlined" onClick={() => setAction("standBy")}>
					Stand by
				</Button>
				<Button size="small" variant="outlined" onClick={() => setAction("expectedMonth")}>
					Mês previsto
				</Button>
				<Button size="small" variant="outlined" onClick={() => setAction("reopen")}>
					Reabrir
				</Button>
				{isManager && (
					<Button size="small" variant="outlined" color="warning" onClick={() => setAction("archive")}>
						Arquivar
					</Button>
				)}
				<Button size="small" onClick={onDone}>
					Limpar seleção
				</Button>
			</Paper>
			<Dialog open={!!action} onClose={close} maxWidth="xs">
				<DialogTitle onClose={close} subtitle={`${ids.length} negócio(s)`}>
					{action ? TITLES[action] : ""}
				</DialogTitle>
				<DialogContent className="space-y-3">
					{action === "owner" && (
						<>
							<SimpleSelect
								label="Novo responsável"
								value={ownerId}
								onChange={setOwnerId}
								options={(users?.data ?? []).filter((u) => u.active).map((u) => ({ value: u.id, label: u.name }))}
							/>
							<Typography variant="caption" color="text.secondary" component="p">
								Cada negócio ganha uma nota de passagem de bastão com a situação, o contato e as tarefas abertas, que
								passam para o novo responsável.
							</Typography>
						</>
					)}
					{action === "expectedMonth" && (
						<TextField
							type="month"
							label="Mês previsto"
							value={month}
							onChange={(e) => setMonth(e.target.value)}
							size="small"
							fullWidth
							slotProps={{ inputLabel: { shrink: true } }}
						/>
					)}
					{action === "standBy" && (
						<TextField
							type="date"
							label="Retomar em (opcional)"
							value={until}
							onChange={(e) => setUntil(e.target.value)}
							size="small"
							fullWidth
							slotProps={{ inputLabel: { shrink: true } }}
						/>
					)}
					{action === "archive" && (
						<Typography variant="body2">
							Os negócios somem das listas e dos painéis, mas podem ser restaurados em Negócios › Arquivados.
						</Typography>
					)}
					{(action === "standBy" || action === "reopen") && (
						<TextField
							label="Observação (opcional)"
							value={note}
							onChange={(e) => setNote(e.target.value)}
							size="small"
							fullWidth
							multiline
							minRows={2}
						/>
					)}
				</DialogContent>
				<DialogActions>
					<Button onClick={close}>Cancelar</Button>
					<Button variant="contained" onClick={run} disabled={disabled || isLoading}>
						Aplicar
					</Button>
				</DialogActions>
			</Dialog>
		</>
	);
}
