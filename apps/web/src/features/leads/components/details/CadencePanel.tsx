import { useNotify } from "@/hooks/useNotify";
import type { Lead } from "@/store/api/@types/lead.types";
import { useCancelCadenceMutation, useReplyCadenceMutation, useStartCadenceMutation } from "@/store/api/hooks";
import { formatShortDate } from "@/utils/formatters";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import { Repeat } from "lucide-react";
import { useLeadDialogs } from "../dialogs/LeadDialogsProvider";

/** Cadência de retomada D0/D2/D5/D10: situação e ações no lead em aberto. */
export function CadencePanel({ lead }: { lead: Lead }) {
	const notify = useNotify();
	const dialogs = useLeadDialogs();
	const [replyCadence, { isLoading: isReplying }] = useReplyCadenceMutation();
	const [cancelCadence, { isLoading: isCanceling }] = useCancelCadenceMutation();
	const cadence = lead.cadence;
	if (!cadence || lead.status !== "OPEN") return null;

	const run = async (action: () => Promise<unknown>, message: string) => {
		try {
			await action();
			notify.success(message);
		} catch (error) {
			notify.apiError(error);
		}
	};

	const handleReply = () =>
		run(() => replyCadence({ id: lead.id }).unwrap(), "Resposta registrada e cadência encerrada");
	const handleCancel = () => run(() => cancelCadence(lead.id).unwrap(), "Cadência cancelada");

	return (
		<Alert
			severity={cadence.finished ? "error" : "info"}
			icon={<Repeat size={20} strokeWidth={1.5} />}
			action={
				<div className="flex flex-wrap gap-1">
					{cadence.finished ? (
						<Button size="small" color="inherit" onClick={() => dialogs.openLose(lead, "Sem resposta")}>
							Marcar como perdido
						</Button>
					) : (
						<Button size="small" color="inherit" onClick={handleCancel} loading={isCanceling}>
							Cancelar
						</Button>
					)}
					<Button
						size="small"
						color="inherit"
						variant="outlined"
						onClick={handleReply}
						loading={isReplying}
						data-cy="lead-action-cadence-reply"
					>
						Registrar resposta
					</Button>
				</div>
			}
		>
			{cadence.finished
				? `Cadência terminou sem resposta (iniciada em ${formatShortDate(cadence.startedAt)}). Sugestão: marcar como perdido com motivo "Sem resposta".`
				: `Cadência de retomada: D${cadence.step} de D${cadence.lastStep} (iniciada em ${formatShortDate(cadence.startedAt)}).`}
		</Alert>
	);
}

/** Botão para iniciar a cadência no lead em aberto que ainda não está nela. */
export function StartCadenceButton({ lead }: { lead: Lead }) {
	const notify = useNotify();
	const [startCadence, { isLoading }] = useStartCadenceMutation();
	if (lead.cadence || lead.status !== "OPEN") return null;

	const handleStart = async () => {
		try {
			await startCadence(lead.id).unwrap();
			notify.success("Cadência iniciada: tarefas D0, D2, D5 e D10 criadas");
		} catch (error) {
			notify.apiError(error);
		}
	};

	return (
		<Button
			variant="outlined"
			color="inherit"
			startIcon={<Repeat size={16} strokeWidth={1.5} />}
			onClick={handleStart}
			loading={isLoading}
			data-cy="lead-action-cadence"
		>
			Iniciar cadência
		</Button>
	);
}
