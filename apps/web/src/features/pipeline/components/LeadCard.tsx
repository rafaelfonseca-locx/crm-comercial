import { UserAvatar } from "@/components/ui/UserAvatar";
import { getTrialProgress } from "@/features/trials/trialProgress";
import type { Lead } from "@/store/api/@types/lead.types";
import { daysSince, formatCurrency, formatRelativeDay } from "@/utils/formatters";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import type { CSSProperties } from "react";
import { ROTTING_DAYS } from "../rotting";

/** Próximo passo em texto: o que é e quando. Atraso em vermelho, sempre com a palavra. */
function NextStepLine({ activity }: { activity: Lead["nextActivity"] }) {
	if (!activity?.dueAt) {
		return (
			<Typography variant="caption" color="warning.main" component="div">
				Sem próximo passo
			</Typography>
		);
	}
	const overdue = new Date(activity.dueAt) < new Date();
	const text = `${overdue ? "Atrasado: " : ""}${formatRelativeDay(activity.dueAt)} · ${activity.title ?? "Atividade"}`;
	return (
		<Typography
			variant="caption"
			color={overdue ? "error" : "text.secondary"}
			component="div"
			className="line-clamp-2 break-words"
			title={text}
		>
			{text}
		</Typography>
	);
}

type LeadCardProps = {
	lead: Lead;
	isDragging?: boolean;
	isOverlay?: boolean;
	onClaim?: (lead: Lead) => void;
	style?: CSSProperties;
};

/**
 * Card do funil: empresa, valor e plano, próximo passo. O resto só aparece quando pede ação
 * (trial em andamento, parado além do normal, quente, cadência sem resposta); o detalhe fica na página do lead.
 */
export function LeadCard({ lead, isDragging, isOverlay, onClaim, style }: LeadCardProps) {
	const daysInStage = daysSince(lead.stageChangedAt);
	const rotLimit = ROTTING_DAYS[lead.stage];
	const isRotting = rotLimit !== null && daysInStage > rotLimit;
	const trial = lead.trial?.status === "ACTIVE" ? getTrialProgress(lead.trial) : null;
	const flags = [
		trial ? (trial.daysLeft < 0 ? "Trial vencido" : `Trial: dia ${trial.currentDay} de ${trial.totalDays}`) : null,
		isRotting ? `Parado há ${daysInStage} dias` : null,
		lead.temperature === "HOT" ? "Quente" : null,
		lead.cadence?.finished ? "Cadência sem resposta" : null,
	].filter(Boolean);
	const flagIsAlert = (trial?.isExpired ?? false) || (lead.cadence?.finished ?? false);

	return (
		<Box
			style={style}
			className="rounded-lg border px-3 py-2.5 select-none space-y-1"
			sx={{
				bgcolor: "background.paper",
				opacity: isDragging ? 0.35 : 1,
				boxShadow: isOverlay ? "0 12px 32px rgba(0,0,0,0.18)" : "0 1px 2px rgba(16,24,40,0.05)",
				transform: isOverlay ? "rotate(1.5deg)" : undefined,
				cursor: isOverlay ? "grabbing" : "pointer",
				transition: "border-color 120ms, box-shadow 120ms",
				"&:hover": { borderColor: "text.disabled", boxShadow: "0 4px 12px rgba(16,24,40,0.08)" },
			}}
			data-cy={`lead-card-${lead.id}`}
		>
			<div className="flex items-start gap-1.5">
				<Typography
					variant="body2"
					fontWeight={600}
					className="flex-1 min-w-0 leading-snug"
					noWrap
					title={lead.companyName ?? lead.name}
				>
					{lead.companyName ?? lead.name}
				</Typography>
				{lead.owner ? (
					<UserAvatar user={lead.owner} size={20} tooltip={`Responsável: ${lead.owner.name}`} />
				) : (
					onClaim && (
						<Button
							size="small"
							variant="outlined"
							color="inherit"
							sx={{ height: 22, fontSize: 11, px: 1, minWidth: 0, borderRadius: 1.5 }}
							onPointerDown={(e) => e.stopPropagation()}
							onClick={(e) => {
								e.stopPropagation();
								onClaim(lead);
							}}
							data-cy={`lead-action-claim-${lead.id}`}
						>
							Assumir
						</Button>
					)
				)}
			</div>

			<Typography variant="caption" component="div" className="tabular-nums" color="text.secondary">
				{lead.estimatedValue !== null ? (
					<>
						<Box component="span" sx={{ color: "text.primary", fontWeight: 600 }}>
							{formatCurrency(lead.estimatedValue)}
						</Box>
						/mês
					</>
				) : (
					"Sem valor"
				)}
				{lead.plan && ` · ${lead.plan}${lead.billingCycle === "ANNUAL" ? " anual" : ""}`}
			</Typography>

			<div className="pt-1.5 border-t space-y-0.5" style={{ borderColor: "var(--mui-palette-divider)" }}>
				<NextStepLine activity={lead.nextActivity} />
				{flags.length > 0 && (
					<Typography
						variant="caption"
						component="div"
						color={flagIsAlert ? "error" : "text.secondary"}
						fontWeight={flagIsAlert ? 600 : 400}
					>
						{flags.join(" · ")}
					</Typography>
				)}
			</div>
		</Box>
	);
}
