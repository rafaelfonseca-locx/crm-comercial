import { DetailField, InfoCard } from "@/features/leads/components/details/InfoCards";
import type { Lead } from "@/store/api/@types/lead.types";
import { formatShortDate } from "@/utils/formatters";
import Button from "@mui/material/Button";
import { HeartPulse } from "lucide-react";
import { useState } from "react";
import { HealthChip } from "./HealthChip";
import { HealthDialog } from "./HealthDialog";

/** Card de pós-venda na página do lead ganho: saúde atual e motivo, se cancelou. */
export function PostSaleCard({ lead }: { lead: Lead }) {
	const [open, setOpen] = useState(false);
	return (
		<InfoCard
			title="Saúde do cliente"
			info="Atualize a saúde do cliente a cada contato. As tarefas de boas-vindas e check-in ficam na agenda do responsável."
			action={
				<Button
					size="small"
					variant="outlined"
					color="inherit"
					startIcon={<HeartPulse size={14} strokeWidth={1.5} />}
					onClick={() => setOpen(true)}
					data-cy="update-health"
				>
					Atualizar
				</Button>
			}
		>
			<div className="grid grid-cols-2 gap-3">
				<DetailField label="Saúde">
					<HealthChip health={lead.health} />
				</DetailField>
				<DetailField
					label="Atualizada em"
					value={lead.healthUpdatedAt ? formatShortDate(lead.healthUpdatedAt) : null}
				/>
				{lead.health === "CHURNED" && (
					<>
						<DetailField label="Cancelou em" value={formatShortDate(lead.churnedAt)} />
						<DetailField label="Motivo" value={lead.churnReason} />
						<DetailField className="col-span-2" label="Detalhe" value={lead.churnDetail} />
					</>
				)}
			</div>
			<HealthDialog open={open} lead={lead} onClose={() => setOpen(false)} />
		</InfoCard>
	);
}
