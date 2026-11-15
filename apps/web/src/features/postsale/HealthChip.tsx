import type { CustomerHealth } from "@/store/api/@types/lead.types";
import Chip from "@mui/material/Chip";
import { HEALTH_META } from "./constants";

export function HealthChip({ health }: { health: CustomerHealth | null }) {
	const meta = HEALTH_META[health ?? "HEALTHY"];
	return (
		<Chip size="small" label={meta.label} color={meta.color} variant={health === "CHURNED" ? "outlined" : "filled"} />
	);
}
