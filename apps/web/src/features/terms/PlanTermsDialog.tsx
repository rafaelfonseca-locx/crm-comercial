import { RHFTextField } from "@/components/form/fields";
import { GridForm } from "@/components/layout/Form";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useNotify } from "@/hooks/useNotify";
import type { PlanTerms } from "@/store/api/@types/terms.types";
import { useUpdatePlanTermsMutation } from "@/store/api/hooks";
import { zodResolver } from "@hookform/resolvers/zod";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod/v3";

const optionalNumber = (message: string) =>
	z.number({ invalid_type_error: message }).min(0, "O valor deve ser positivo").nullable();

const schema = z
	.object({
		monthlyPrice: optionalNumber("Valor inválido"),
		annualPrice: optionalNumber("Valor inválido"),
		maxUsers: z.number({ invalid_type_error: "Limite inválido" }).int("Use um número inteiro").min(1).nullable(),
		maxContracts: z.number({ invalid_type_error: "Limite inválido" }).int("Use um número inteiro").min(1).nullable(),
		features: z.string().max(3000),
		excluded: z.string().max(1000),
		support: z.string().trim().max(120).nullable(),
	})
	.refine((v) => v.monthlyPrice === null || v.annualPrice === null || v.annualPrice <= v.monthlyPrice, {
		path: ["annualPrice"],
		message: "O anual não pode custar mais por mês que o mensal",
	});
type Form = z.infer<typeof schema>;

/** Uma linha por item, sem linhas vazias nem repetidas. */
const toList = (text: string) => [
	...new Set(
		text
			.split("\n")
			.map((s) => s.trim())
			.filter(Boolean),
	),
];

export function PlanTermsDialog({
	plan,
	previousPlan,
	onClose,
}: { plan: PlanTerms | null; previousPlan: string | null; onClose: () => void }) {
	const notify = useNotify();
	const [updatePlan, { isLoading }] = useUpdatePlanTermsMutation();
	const {
		control,
		handleSubmit,
		reset,
		formState: { errors },
	} = useForm<Form>({ resolver: zodResolver(schema) });

	useEffect(() => {
		if (plan)
			reset({
				monthlyPrice: plan.monthlyPrice,
				annualPrice: plan.annualPrice,
				maxUsers: plan.maxUsers,
				maxContracts: plan.maxContracts,
				features: plan.features.join("\n"),
				excluded: plan.excluded.join("\n"),
				support: plan.support,
			});
	}, [plan, reset]);

	const handleSave = async (values: Form) => {
		if (!plan) return;
		try {
			await updatePlan({
				name: plan.name,
				...values,
				features: toList(values.features),
				excluded: toList(values.excluded),
				support: values.support?.trim() || null,
			}).unwrap();
			notify.success(`Condições do ${plan.name} atualizadas`);
			onClose();
		} catch (error) {
			notify.apiError(error);
		}
	};

	const money = { input: { startAdornment: <InputAdornment position="start">R$</InputAdornment> } };

	return (
		<Dialog open={!!plan} onClose={isLoading ? undefined : onClose} maxWidth="sm" data-cy="plan-terms-dialog">
			<DialogTitle onClose={onClose} subtitle="Valores e limites padrão. A negociação de cada lead parte daqui.">
				Condições do {plan?.name}
			</DialogTitle>
			<DialogContent>
				<form id="plan-terms-form" onSubmit={handleSubmit(handleSave)} noValidate>
					<GridForm>
						<RHFTextField
							className="col-span-12 md:col-span-6"
							control={control}
							name="monthlyPrice"
							label="Mensal (por mês)"
							type="number"
							disabled={isLoading}
							error={!!errors.monthlyPrice}
							helperText={errors.monthlyPrice?.message ?? "Vazio: sob consulta"}
							slotProps={{ ...money, htmlInput: { min: 0, step: 0.01 } }}
						/>
						<RHFTextField
							className="col-span-12 md:col-span-6"
							control={control}
							name="annualPrice"
							label="Anual (por mês)"
							type="number"
							disabled={isLoading}
							error={!!errors.annualPrice}
							helperText={errors.annualPrice?.message ?? "Valor mensal no ciclo anual"}
							slotProps={{ ...money, htmlInput: { min: 0, step: 0.01 } }}
						/>
						<RHFTextField
							className="col-span-12 md:col-span-6"
							control={control}
							name="maxUsers"
							label="Usuários"
							type="number"
							disabled={isLoading}
							error={!!errors.maxUsers}
							helperText={errors.maxUsers?.message ?? "Vazio: sob medida"}
							slotProps={{ htmlInput: { min: 1, step: 1 } }}
						/>
						<RHFTextField
							className="col-span-12 md:col-span-6"
							control={control}
							name="maxContracts"
							label="Contratos"
							type="number"
							disabled={isLoading}
							error={!!errors.maxContracts}
							helperText={errors.maxContracts?.message ?? "Vazio: sob medida"}
							slotProps={{ htmlInput: { min: 1, step: 1 } }}
						/>
						<RHFTextField
							className="col-span-12"
							control={control}
							name="features"
							label={previousPlan ? `O que acrescenta ao ${previousPlan}` : "Módulos e recursos"}
							multiline
							minRows={4}
							disabled={isLoading}
							helperText="Um item por linha"
						/>
						<RHFTextField
							className="col-span-12 md:col-span-6"
							control={control}
							name="excluded"
							label="Não inclui"
							multiline
							minRows={2}
							disabled={isLoading}
							helperText="Um item por linha (ex.: IA)"
						/>
						<RHFTextField
							className="col-span-12 md:col-span-6"
							control={control}
							name="support"
							label="Suporte"
							disabled={isLoading}
							helperText="Ex.: Suporte por chamado"
						/>
					</GridForm>
				</form>
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose} disabled={isLoading}>
					Cancelar
				</Button>
				<Button type="submit" form="plan-terms-form" loading={isLoading}>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}
