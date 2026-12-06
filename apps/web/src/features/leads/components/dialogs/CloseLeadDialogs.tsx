import { RHFDateField, RHFSelect, RHFTextField } from "@/components/form/fields";
import { GridForm } from "@/components/layout/Form";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { calculateReferral, describeCommission, describeDiscount } from "@/features/partners/agreement";
import { describeQuote, planOptions, priceKey, usePriceAutofill, useTerms } from "@/features/terms/terms";
import { useNotify } from "@/hooks/useNotify";
import type { Lead } from "@/store/api/@types/lead.types";
import {
	useLoseLeadMutation,
	useNurtureLeadMutation,
	useSetWonDateMutation,
	useWinLeadMutation,
} from "@/store/api/hooks";
import { zodResolver } from "@hookform/resolvers/zod";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import { useCallback, useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod/v3";
import { BILLING_CYCLE_LABELS, LOST_REASONS } from "../../constants";

type Props = { open: boolean; lead: Lead | null; onClose: () => void };

/**
 * Data escolhida no calendário (meia-noite local) → momento da venda:
 * hoje vira "agora"; outro dia vira meio-dia, para não cair no dia anterior em outro fuso.
 */
export function closingMoment(iso: string) {
	const picked = new Date(iso);
	const now = new Date();
	if (picked.toDateString() === now.toDateString()) return now.toISOString();
	picked.setHours(12, 0, 0, 0);
	return picked.toISOString();
}

const wonAtField = z
	.string({ required_error: "Informe a data de fechamento", invalid_type_error: "Informe a data de fechamento" })
	.refine((v) => new Date(v).getTime() <= Date.now(), "A data de fechamento não pode ser futura");

const winSchema = z.object({
	wonAt: wonAtField,
	estimatedValue: z
		.number({ invalid_type_error: "Valor é obrigatório", required_error: "Valor é obrigatório" })
		.min(0, "O valor deve ser positivo"),
	plan: z.string().nullish(),
	billingCycle: z.enum(["MONTHLY", "ANNUAL"]).nullish(),
	note: z.string().trim().max(2000).nullish(),
	referralDiscount: z.number({ invalid_type_error: "Valor inválido" }).min(0, "O valor deve ser positivo").nullish(),
	commissionAmount: z.number({ invalid_type_error: "Valor inválido" }).min(0, "O valor deve ser positivo").nullish(),
});
type WinSchema = z.infer<typeof winSchema>;

export function WinLeadDialog({ open, lead, onClose }: Props) {
	const notify = useNotify();
	const [winLead, { isLoading }] = useWinLeadMutation();
	const {
		control,
		handleSubmit,
		reset,
		setValue,
		formState: { errors },
	} = useForm<WinSchema>({ resolver: zodResolver(winSchema) });
	const [plan, billingCycle, estimatedValue] = useWatch({ control, name: ["plan", "billingCycle", "estimatedValue"] });
	const partner = lead?.referredBy ?? null;
	const discountLabel = partner ? describeDiscount(partner) : null;
	const commissionLabel = partner ? describeCommission(partner) : null;

	// Indicação de parceiro: desconto e remuneração calculados pelo acordo (dá para ajustar)
	useEffect(() => {
		if (!open || !partner) return;
		const calculated = calculateReferral(partner, Number.isFinite(estimatedValue) ? estimatedValue : null);
		setValue("referralDiscount", calculated.referralDiscount);
		setValue("commissionAmount", calculated.commissionAmount);
	}, [open, partner, estimatedValue, setValue]);

	// Trocar plano ou ciclo preenche o valor pela tabela (ou pelo preço da campanha do lead); dá para ajustar.
	// O valor já negociado no lead é mantido ao abrir.
	const { plans, quote } = useTerms();
	const campaignId = lead?.campaignId ?? null;
	usePriceAutofill({
		active: open,
		plan,
		cycle: billingCycle,
		campaignId,
		savedKey:
			lead?.estimatedValue !== null && lead?.estimatedValue !== undefined
				? priceKey(lead.plan, lead.billingCycle ?? "MONTHLY", campaignId)
				: null,
		onPrice: useCallback((price: number) => setValue("estimatedValue", price), [setValue]),
	});
	const reference = describeQuote(quote(plan, billingCycle, campaignId));

	useEffect(() => {
		if (open && lead)
			reset({
				estimatedValue: lead.estimatedValue ?? (undefined as unknown as number),
				plan: lead.plan,
				billingCycle: lead.billingCycle ?? "MONTHLY",
				note: null,
				wonAt: new Date().toISOString(),
				...(lead.referredBy ? calculateReferral(lead.referredBy, lead.estimatedValue) : {}),
			});
	}, [open, lead, reset]);

	const handleSave = async (values: WinSchema) => {
		if (!lead) return;
		try {
			const { referralDiscount, commissionAmount, wonAt, ...rest } = values;
			await winLead({
				id: lead.id,
				...rest,
				wonAt: closingMoment(wonAt),
				...(partner ? { referralDiscount, commissionAmount } : {}),
			}).unwrap();
			notify.success("Venda registrada com sucesso 🎉");
			onClose();
		} catch (error) {
			notify.apiError(error);
		}
	};

	return (
		<Dialog open={open} onClose={isLoading ? undefined : onClose} maxWidth="xs" data-cy="win-lead-dialog">
			<DialogTitle onClose={onClose} subtitle={lead?.companyName ?? lead?.name}>
				Marcar como ganho
			</DialogTitle>
			<DialogContent>
				<form id="win-form" onSubmit={handleSubmit(handleSave)} noValidate>
					<GridForm>
						<RHFTextField
							className="col-span-12"
							control={control}
							name="estimatedValue"
							label="Valor mensal fechado*"
							type="number"
							autoFocus
							disabled={isLoading}
							error={!!errors.estimatedValue}
							helperText={errors.estimatedValue?.message ?? reference ?? " "}
							slotProps={{
								input: { startAdornment: <InputAdornment position="start">R$</InputAdornment> },
								htmlInput: { min: 0, step: 0.01 },
							}}
						/>
						<RHFDateField
							className="col-span-12"
							control={control}
							name="wonAt"
							label="Data de fechamento*"
							disableFuture
							disabled={isLoading}
							error={!!errors.wonAt}
							helperText={errors.wonAt?.message ?? "Dia em que o cliente fechou; conta nas metas desse mês"}
						/>
						<RHFSelect
							className="col-span-12 md:col-span-6"
							control={control}
							name="plan"
							label="Plano contratado"
							options={planOptions(plans, lead?.plan)}
							disabled={isLoading}
						/>
						<RHFSelect
							className="col-span-12 md:col-span-6"
							control={control}
							name="billingCycle"
							label="Ciclo"
							emptyLabel={false}
							options={(["MONTHLY", "ANNUAL"] as const).map((c) => ({ label: BILLING_CYCLE_LABELS[c], value: c }))}
							disabled={isLoading}
						/>
						{partner && (
							<>
								<Alert severity="info" className="col-span-12" data-cy="win-partner-agreement">
									Indicado por <strong>{partner.companyName ?? partner.name}</strong>.{" "}
									{discountLabel ? `Desconto para o cliente: ${discountLabel}.` : "Sem desconto para o cliente."}{" "}
									{commissionLabel
										? `Remuneração do parceiro: ${commissionLabel}.`
										: "Sem remuneração para o parceiro."}
								</Alert>
								{discountLabel && (
									<RHFTextField
										className={`col-span-12 ${commissionLabel ? "md:col-span-6" : ""}`}
										control={control}
										name="referralDiscount"
										label="Desconto aplicado (por mês)"
										type="number"
										disabled={isLoading}
										error={!!errors.referralDiscount}
										helperText={errors.referralDiscount?.message ?? "Sobre o valor mensal acima"}
										slotProps={{
											input: { startAdornment: <InputAdornment position="start">R$</InputAdornment> },
											htmlInput: { min: 0, step: 10 },
										}}
									/>
								)}
								{commissionLabel && (
									<RHFTextField
										className={`col-span-12 ${discountLabel ? "md:col-span-6" : ""}`}
										control={control}
										name="commissionAmount"
										label="Remuneração do parceiro"
										type="number"
										disabled={isLoading}
										error={!!errors.commissionAmount}
										helperText={
											errors.commissionAmount?.message ??
											(partner.commissionType !== "FIXED" && !partner.commissionMonths
												? "Recorrente: valor por mês"
												: "Total do acordo; fica pendente até ser paga")
										}
										slotProps={{
											input: { startAdornment: <InputAdornment position="start">R$</InputAdornment> },
											htmlInput: { min: 0, step: 10 },
										}}
									/>
								)}
							</>
						)}
						<RHFTextField
							className="col-span-12"
							control={control}
							name="note"
							label="Observação"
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
				<Button type="submit" form="win-form" color="success" loading={isLoading} data-cy="save-win">
					Confirmar venda
				</Button>
			</DialogActions>
		</Dialog>
	);
}

const loseSchema = z.object({
	reason: z
		.string({ required_error: "Motivo é obrigatório", invalid_type_error: "Motivo é obrigatório" })
		.min(1, "Motivo é obrigatório"),
	detail: z
		.string({ required_error: "Detalhe o motivo", invalid_type_error: "Detalhe o motivo" })
		.trim()
		.min(1, "Detalhe o motivo")
		.max(500, "Deve conter no máximo 500 caracteres"),
	note: z.string().trim().max(2000).nullish(),
});
type LoseSchema = z.infer<typeof loseSchema>;

export function LoseLeadDialog({ open, lead, onClose, defaultReason }: Props & { defaultReason?: string }) {
	const notify = useNotify();
	const [loseLead, { isLoading }] = useLoseLeadMutation();
	const {
		control,
		handleSubmit,
		reset,
		formState: { errors },
	} = useForm<LoseSchema>({ resolver: zodResolver(loseSchema) });

	useEffect(() => {
		if (open) reset({ reason: defaultReason ?? "", detail: "", note: null });
	}, [open, reset, defaultReason]);

	const handleSave = async (values: LoseSchema) => {
		if (!lead) return;
		try {
			await loseLead({ id: lead.id, ...values }).unwrap();
			notify.success("Lead marcado como perdido");
			onClose();
		} catch (error) {
			notify.apiError(error);
		}
	};

	return (
		<Dialog open={open} onClose={isLoading ? undefined : onClose} maxWidth="xs" data-cy="lose-lead-dialog">
			<DialogTitle onClose={onClose} subtitle={lead?.companyName ?? lead?.name}>
				Marcar como perdido
			</DialogTitle>
			<DialogContent>
				<form id="lose-form" onSubmit={handleSubmit(handleSave)} noValidate>
					<GridForm>
						<RHFSelect
							className="col-span-12"
							control={control}
							name="reason"
							label="Motivo*"
							emptyLabel={false}
							options={LOST_REASONS.map((r) => ({ label: r, value: r }))}
							disabled={isLoading}
							error={!!errors.reason}
							helperText={errors.reason?.message}
						/>
						<RHFTextField
							className="col-span-12"
							control={control}
							name="detail"
							label="Detalhe do motivo*"
							placeholder="Ex.: achou caro para 3 imóveis; pediu emissão de nota fiscal"
							multiline
							minRows={2}
							disabled={isLoading}
							error={!!errors.detail}
							helperText={
								errors.detail?.message ??
								"Funcionalidades pedidas podem ser registradas no lead, em Editar, para o relatório de produto."
							}
						/>
						<RHFTextField
							className="col-span-12"
							control={control}
							name="note"
							label="Observação"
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
				<Button type="submit" form="lose-form" color="error" loading={isLoading} data-cy="save-lose">
					Marcar como perdido
				</Button>
			</DialogActions>
		</Dialog>
	);
}

const nurtureSchema = z.object({
	resumeAt: z
		.string({ required_error: "Informe quando retomar", invalid_type_error: "Informe quando retomar" })
		.min(1, "Informe quando retomar"),
	note: z.string().trim().max(2000).nullish(),
});
type NurtureSchema = z.infer<typeof nurtureSchema>;

/** Em nutrição: sai do pipeline ativo sem contar como perda; cria a tarefa de retomada para o responsável. */
export function NurtureLeadDialog({ open, lead, onClose }: Props) {
	const notify = useNotify();
	const [nurtureLead, { isLoading }] = useNurtureLeadMutation();
	const {
		control,
		handleSubmit,
		reset,
		formState: { errors },
	} = useForm<NurtureSchema>({ resolver: zodResolver(nurtureSchema) });

	useEffect(() => {
		if (!open) return;
		const inAMonth = new Date();
		inAMonth.setDate(inAMonth.getDate() + 30);
		inAMonth.setHours(9, 0, 0, 0);
		reset({ resumeAt: inAMonth.toISOString(), note: null });
	}, [open, reset]);

	const handleSave = async (values: NurtureSchema) => {
		if (!lead) return;
		try {
			await nurtureLead({ id: lead.id, ...values }).unwrap();
			notify.success("Lead movido para nutrição");
			onClose();
		} catch (error) {
			notify.apiError(error);
		}
	};

	return (
		<Dialog open={open} onClose={isLoading ? undefined : onClose} maxWidth="xs" data-cy="nurture-lead-dialog">
			<DialogTitle onClose={onClose} subtitle={lead?.companyName ?? lead?.name}>
				Mover para nutrição
			</DialogTitle>
			<DialogContent>
				<form id="nurture-form" onSubmit={handleSubmit(handleSave)} noValidate>
					<GridForm>
						<RHFDateField
							className="col-span-12"
							control={control}
							name="resumeAt"
							label="Retomar em*"
							disablePast
							disabled={isLoading}
							error={!!errors.resumeAt}
							helperText={
								errors.resumeAt?.message ??
								"Sai do pipeline ativo, não conta como perda e cria uma tarefa de retomada para o responsável."
							}
						/>
						<RHFTextField
							className="col-span-12"
							control={control}
							name="note"
							label="Observação"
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
				<Button type="submit" form="nurture-form" loading={isLoading} data-cy="save-nurture">
					Mover para nutrição
				</Button>
			</DialogActions>
		</Dialog>
	);
}

const wonDateSchema = z.object({ wonAt: wonAtField });
type WonDateSchema = z.infer<typeof wonDateSchema>;

/** Gestores corrigem a data de fechamento de uma venda já registrada. */
export function WonDateDialog({ open, lead, onClose }: Props) {
	const notify = useNotify();
	const [setWonDate, { isLoading }] = useSetWonDateMutation();
	const {
		control,
		handleSubmit,
		reset,
		formState: { errors },
	} = useForm<WonDateSchema>({ resolver: zodResolver(wonDateSchema) });

	useEffect(() => {
		if (open && lead) reset({ wonAt: lead.wonAt ?? new Date().toISOString() });
	}, [open, lead, reset]);

	const handleSave = async (values: WonDateSchema) => {
		if (!lead) return;
		try {
			await setWonDate({ id: lead.id, wonAt: closingMoment(values.wonAt) }).unwrap();
			notify.success("Data de fechamento alterada");
			onClose();
		} catch (error) {
			notify.apiError(error);
		}
	};

	return (
		<Dialog open={open} onClose={isLoading ? undefined : onClose} maxWidth="xs" data-cy="won-date-dialog">
			<DialogTitle onClose={onClose} subtitle={lead?.companyName ?? lead?.name}>
				Data de fechamento
			</DialogTitle>
			<DialogContent>
				<form id="won-date-form" onSubmit={handleSubmit(handleSave)} noValidate>
					<GridForm>
						<RHFDateField
							className="col-span-12"
							control={control}
							name="wonAt"
							label="Fechou em*"
							disableFuture
							disabled={isLoading}
							error={!!errors.wonAt}
							helperText={errors.wonAt?.message ?? "A alteração fica registrada no histórico do lead"}
						/>
					</GridForm>
				</form>
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose} disabled={isLoading}>
					Cancelar
				</Button>
				<Button type="submit" form="won-date-form" loading={isLoading}>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}
