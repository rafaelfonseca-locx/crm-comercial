import { RHFSelect, RHFTextField } from "@/components/form/fields";
import { GridForm } from "@/components/layout/Form";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useNotify } from "@/hooks/useNotify";
import type { CommercialTerms } from "@/store/api/@types/terms.types";
import { useUpdateCommercialTermsMutation } from "@/store/api/hooks";
import { zodResolver } from "@hookform/resolvers/zod";
import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormHelperText from "@mui/material/FormHelperText";
import InputAdornment from "@mui/material/InputAdornment";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import { type ReactNode, useEffect } from "react";
import { type Control, Controller, useForm } from "react-hook-form";
import { z } from "zod/v3";
import { PAYMENT_METHOD_LABELS } from "./terms";

const whole = (label: string, max = 365) =>
	z
		.number({ invalid_type_error: `${label} é obrigatório` })
		.int("Use um número inteiro")
		.min(0, "Não pode ser negativo")
		.max(max, `No máximo ${max}`);

const schema = z
	.object({
		preferredPaymentMethod: z.enum(["CARD", "PIX", "BOLETO"]),
		monthlyRecurringCard: z.boolean(),
		annualRecurringCard: z.boolean(),
		annualUpfrontPix: z.boolean(),
		annualUpfrontCard: z.boolean(),
		adjustmentIndex: z.string().trim().min(1, "Índice é obrigatório").max(30),
		adjustmentEveryMonths: whole("Periodicidade", 60).min(1, "Mínimo de 1 mês"),
		autoRenewal: z.boolean(),
		renewalNoticeDays: whole("Aviso"),
		optOutFromDays: whole("Início da janela"),
		optOutUntilDays: whole("Fim da janela"),
		monthlyCancelNoticeBusinessDays: whole("Aviso", 60),
		monthlyCancelPenalty: z.boolean(),
		annualRefund: z.boolean(),
		upgradeProRata: z.boolean(),
		downgradeNextCycle: z.boolean(),
		notes: z.string().trim().max(2000).nullable(),
	})
	.refine((v) => v.optOutFromDays > v.optOutUntilDays, {
		path: ["optOutFromDays"],
		message: "Deve ser maior que o fim da janela (ex.: de 45 a 5 dias antes)",
	})
	.refine((v) => v.monthlyRecurringCard || v.annualRecurringCard || v.annualUpfrontPix || v.annualUpfrontCard, {
		path: ["monthlyRecurringCard"],
		message: "Deixe ao menos uma forma de pagamento",
	});
type Form = z.infer<typeof schema>;

type BoolField = {
	[K in keyof Form]: Form[K] extends boolean ? K : never;
}[keyof Form];

function SwitchField({ control, name, label }: { control: Control<Form>; name: BoolField; label: string }) {
	return (
		<Controller
			control={control}
			name={name}
			render={({ field }) => (
				<FormControlLabel
					className="col-span-12 md:col-span-6"
					control={<Switch checked={!!field.value} onChange={(_, checked) => field.onChange(checked)} />}
					label={<Typography variant="body2">{label}</Typography>}
				/>
			)}
		/>
	);
}

function Group({ title, children }: { title: string; children: ReactNode }) {
	return (
		<>
			<Typography variant="subtitle2" className="col-span-12 font-bold pt-2">
				{title}
			</Typography>
			{children}
		</>
	);
}

export function CommercialTermsDialog({
	open,
	rules,
	onClose,
}: { open: boolean; rules: CommercialTerms | undefined; onClose: () => void }) {
	const notify = useNotify();
	const [save, { isLoading }] = useUpdateCommercialTermsMutation();
	const {
		control,
		handleSubmit,
		reset,
		formState: { errors },
	} = useForm<Form>({ resolver: zodResolver(schema) });

	useEffect(() => {
		if (open && rules) reset({ ...rules, notes: rules.notes ?? null });
	}, [open, rules, reset]);

	const handleSave = async (values: Form) => {
		try {
			await save({ ...values, notes: values.notes || null }).unwrap();
			notify.success("Regras comerciais atualizadas");
			onClose();
		} catch (error) {
			notify.apiError(error);
		}
	};

	const daysAdornment = (unit = "dias") => ({
		input: { endAdornment: <InputAdornment position="end">{unit}</InputAdornment> },
	});

	return (
		<Dialog open={open} onClose={isLoading ? undefined : onClose} maxWidth="sm" data-cy="commercial-terms-dialog">
			<DialogTitle onClose={onClose} subtitle="Valem para todos os planos, conforme o Anexo III.">
				Regras comerciais padrão
			</DialogTitle>
			<DialogContent>
				<form id="commercial-terms-form" onSubmit={handleSubmit(handleSave)} noValidate>
					<GridForm>
						<Group title="Pagamento">
							<RHFSelect
								className="col-span-12"
								control={control}
								name="preferredPaymentMethod"
								label="Forma preferencial"
								emptyLabel={false}
								options={Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => ({ value, label }))}
								disabled={isLoading}
							/>
							<SwitchField control={control} name="monthlyRecurringCard" label="Mensal recorrente no cartão" />
							<SwitchField control={control} name="annualRecurringCard" label="Anual recorrente no cartão" />
							<SwitchField control={control} name="annualUpfrontPix" label="Anual à vista no Pix" />
							<SwitchField control={control} name="annualUpfrontCard" label="Anual à vista no cartão" />
							{errors.monthlyRecurringCard && (
								<FormHelperText error className="col-span-12">
									{errors.monthlyRecurringCard.message}
								</FormHelperText>
							)}
						</Group>
						<Group title="Reajuste">
							<RHFTextField
								className="col-span-12 md:col-span-6"
								control={control}
								name="adjustmentIndex"
								label="Índice"
								disabled={isLoading}
								error={!!errors.adjustmentIndex}
								helperText={errors.adjustmentIndex?.message ?? "Ex.: IPCA"}
							/>
							<RHFTextField
								className="col-span-12 md:col-span-6"
								control={control}
								name="adjustmentEveryMonths"
								label="A cada"
								type="number"
								disabled={isLoading}
								error={!!errors.adjustmentEveryMonths}
								helperText={errors.adjustmentEveryMonths?.message ?? " "}
								slotProps={daysAdornment("meses")}
							/>
						</Group>
						<Group title="Renovação do anual">
							<SwitchField control={control} name="autoRenewal" label="Renovação automática" />
							<RHFTextField
								className="col-span-12 md:col-span-6"
								control={control}
								name="renewalNoticeDays"
								label="Aviso antes do fim do ciclo"
								type="number"
								disabled={isLoading}
								error={!!errors.renewalNoticeDays}
								helperText={errors.renewalNoticeDays?.message ?? " "}
								slotProps={daysAdornment()}
							/>
							<RHFTextField
								className="col-span-12 md:col-span-6"
								control={control}
								name="optOutFromDays"
								label="Pedir para não renovar a partir de"
								type="number"
								disabled={isLoading}
								error={!!errors.optOutFromDays}
								helperText={errors.optOutFromDays?.message ?? "Dias antes da renovação"}
								slotProps={daysAdornment()}
							/>
							<RHFTextField
								className="col-span-12 md:col-span-6"
								control={control}
								name="optOutUntilDays"
								label="Até"
								type="number"
								disabled={isLoading}
								error={!!errors.optOutUntilDays}
								helperText={errors.optOutUntilDays?.message ?? "Dias antes da renovação"}
								slotProps={daysAdornment()}
							/>
						</Group>
						<Group title="Cancelamento">
							<RHFTextField
								className="col-span-12 md:col-span-6"
								control={control}
								name="monthlyCancelNoticeBusinessDays"
								label="Aviso para cancelar o mensal"
								type="number"
								disabled={isLoading}
								error={!!errors.monthlyCancelNoticeBusinessDays}
								helperText={errors.monthlyCancelNoticeBusinessDays?.message ?? " "}
								slotProps={daysAdornment("dias úteis")}
							/>
							<SwitchField control={control} name="monthlyCancelPenalty" label="Multa ao cancelar o mensal" />
							<SwitchField control={control} name="annualRefund" label="Reembolso proporcional no anual" />
						</Group>
						<Group title="Mudança de plano">
							<SwitchField control={control} name="upgradeProRata" label="Upgrade a qualquer momento, pro rata" />
							<SwitchField control={control} name="downgradeNextCycle" label="Downgrade só no ciclo seguinte" />
						</Group>
						<RHFTextField
							className="col-span-12"
							control={control}
							name="notes"
							label="Observações"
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
				<Button type="submit" form="commercial-terms-form" loading={isLoading}>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}
