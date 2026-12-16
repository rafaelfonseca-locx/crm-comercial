import type { CustomerHealth } from "@/store/api/@types/lead.types";
import Chip from "@mui/material/Chip";
import { CircleAlert, CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import { HEALTH_META } from "./constants";

const HEALTH_ICON = {
	HEALTHY: CircleCheck,
	ATTENTION: TriangleAlert,
	AT_RISK: CircleAlert,
	CHURNED: CircleX,
} satisfies Record<CustomerHealth, unknown>;

/** Ícone da saúde: a saúde nunca aparece só pela cor. */
export function HealthIcon({ health, size = 14 }: { health: CustomerHealth; size?: number }) {
	const Icon = HEALTH_ICON[health];
	return <Icon size={size} strokeWidth={1.75} aria-hidden />;
}

export function HealthChip({ health }: { health: CustomerHealth | null }) {
	const h = health ?? "HEALTHY";
	const meta = HEALTH_META[h];
	return (
		<Chip
			size="small"
			icon={<HealthIcon health={h} />}
			label={meta.label}
			color={meta.color}
			variant={health === "CHURNED" ? "outlined" : "filled"}
		/>
	);
}
