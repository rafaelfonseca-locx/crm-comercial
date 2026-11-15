import { RHFSelect, RHFTextField } from "@/components/form/fields";
import { GridForm } from "@/components/layout/Form";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useNotify } from "@/hooks/useNotify";
import type { CustomerHealth } from "@/store/api/@types/lead.types";
import { useUpdateCustomerHealthMutation } from "@/store/api/hooks";
import { zodResolver } from "@hookform/resolvers/zod";
import Button from "@mui/material/Button";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod/v3";
import { CHURN_REASONS, HEALTH_META, HEALTH_ORDER } from "./constants";

type HealthLead = { id: number; name: string; companyName: string | null; health: CustomerHealth | null };
type Props = { open: boolean; lead: HealthLead | null; onClose: () => void };

const healthSchema = z
	.object({
		health: z.enum(["HEALTHY", "ATTENTION", "AT_RISK", "CHURNED"]),
		churnReason: z.string().nullish(),
		churnDetail: z.string().trim().max(2000).nullish(),
		note: z.string().trim().max(2000).nullish(),
	})
	.superRefine((data, ctx) => {
		if (data.health !== "CHURNED") return;
		if (!data.churnReason) {
			ctx.addIssue({ code: "custom", path: ["churnReason"], message: "Motivo do cancelamento é obrigatório" });
		}
		if (!data.churnDetail) {
			ctx.addIssue({ code: "custom", path: ["churnDetail"], message: "Conte o que aconteceu" });
		}
	});
type HealthSchema = z.infer<typeof healthSchema>;

/** Atualiza a saúde do cliente a cada contato; ao marcar Cancelou, o motivo é obrigatório. */
export function HealthDialog({ open, lead, onClose }: Props) {
	const notify = useNotify();
	const [updateHealth, { isLoading }] = useUpdateCustomerHealthMutation();
	const {
		control,
		handleSubmit,
		reset,
		formState: { errors },
	} = useForm<HealthSchema>({ resolver: zodResolver(healthSchema) });
	const health = useWatch({ control, name: "health" });

	useEffect(() => {
		if (open) reset({ health: lead?.health ?? "HEALTHY", churnReason: "", churnDetail: null, note: null });
	}, [open, lead, reset]);

	const handleSave = async (values: HealthSchema) => {
		if (!lead) return;
		const churned = values.health === "CHURNED";
		try {
			await updateHealth({
				leadId: lead.id,
				health: values.health,
				churnReason: churned ? values.churnReason : null,
				churnDetail: churned ? values.churnDetail : null,
				note: values.note,
			}).unwrap();
			notify.success(churned ? "Cancelamento registrado" : "Saúde do cliente atualizada");
			onClose();
		} catch (error) {
			notify.apiError(error);
		}
	};

	return (
		<Dialog open={open} onClose={isLoading ? undefined : onClose} maxWidth="xs" data-cy="health-dialog">
			<DialogTitle onClose={onClose} subtitle={lead?.companyName ?? lead?.name}>
				Saúde do cliente
			</DialogTitle>
			<DialogContent>
				<form id="health-form" onSubmit={handleSubmit(handleSave)} noValidate>
					<GridForm>
						<RHFSelect
							className="col-span-12"
							control={control}
							name="health"
							label="Saúde*"
							emptyLabel={false}
							options={HEALTH_ORDER.map((h) => ({
								label: `${HEALTH_META[h].label} · ${HEALTH_META[h].description}`,
								value: h,
							}))}
							disabled={isLoading}
						/>
						{health === "CHURNED" && (
							<>
								<RHFSelect
									className="col-span-12"
									control={control}
									name="churnReason"
									label="Motivo do cancelamento*"
									emptyLabel={false}
									options={CHURN_REASONS.map((r) => ({ label: r, value: r }))}
									disabled={isLoading}
									error={!!errors.churnReason}
									helperText={errors.churnReason?.message}
								/>
								<RHFTextField
									className="col-span-12"
									control={control}
									name="churnDetail"
									label="Detalhe do cancelamento*"
									multiline
									minRows={3}
									disabled={isLoading}
									error={!!errors.churnDetail}
									helperText={errors.churnDetail?.message}
								/>
							</>
						)}
						<RHFTextField
							className="col-span-12"
							control={control}
							name="note"
							label="Como foi o contato"
							multiline
							minRows={2}
							disabled={isLoading}
						/>
					</GridForm>
				</form>
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose} disabled={isLoading}>
					Cancelar
				</Button>
				<Button
					type="submit"
					form="health-form"
					color={health === "CHURNED" ? "error" : "primary"}
					loading={isLoading}
					data-cy="save-health"
				>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}
