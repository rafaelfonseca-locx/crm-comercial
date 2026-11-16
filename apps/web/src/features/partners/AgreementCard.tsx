import { RHFSelect, RHFTextField } from "@/components/form/fields";
import { GridForm } from "@/components/layout/Form";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { DetailField, InfoCard } from "@/features/leads/components/details/InfoCards";
import { useNotify } from "@/hooks/useNotify";
import type { Lead } from "@/store/api/@types/lead.types";
import { useGetUsersQuery, useUpdatePartnerAgreementMutation } from "@/store/api/hooks";
import { zodResolver } from "@hookform/resolvers/zod";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod/v3";
import {
	AGREEMENT_LABELS,
	COMMISSION_TYPE_LABELS,
	describeCommission,
	describeDiscount,
	hasCommission,
	hasDiscount,
} from "./agreement";

const FORM_ID = "agreement-form";

const optionalNumber = z.number({ invalid_type_error: "Valor inválido" }).min(0, "O valor deve ser positivo").nullish();
const optionalMonths = z.number({ invalid_type_error: "Valor inválido" }).int().min(1, "Mínimo de 1 mês").nullish();

const agreementFormSchema = z
	.object({
		agreementType: z.enum(["REFERRAL_ONLY", "DISCOUNT", "COMMISSION", "DISCOUNT_AND_COMMISSION"]),
		discountType: z.enum(["PERCENT", "FIXED"]).nullish(),
		discountValue: optionalNumber,
		discountMonths: optionalMonths,
		commissionType: z.enum(["PERCENT", "FIXED", "SUBSCRIPTION_DISCOUNT"]).nullish(),
		commissionValue: optionalNumber,
		commissionMonths: optionalMonths,
		agreementNotes: z.string().trim().max(2000).nullish(),
		referralDefaultOwnerId: z.string().nullish(),
	})
	.superRefine((v, ctx) => {
		if (hasDiscount(v) && (v.discountValue === null || v.discountValue === undefined)) {
			ctx.addIssue({ code: "custom", path: ["discountValue"], message: "Informe o desconto" });
		}
		if (hasDiscount(v) && v.discountType === "PERCENT" && (v.discountValue ?? 0) > 100) {
			ctx.addIssue({ code: "custom", path: ["discountValue"], message: "Máximo de 100%" });
		}
		if (hasCommission(v) && (v.commissionValue === null || v.commissionValue === undefined)) {
			ctx.addIssue({ code: "custom", path: ["commissionValue"], message: "Informe a remuneração" });
		}
		if (hasCommission(v) && v.commissionType === "PERCENT" && (v.commissionValue ?? 0) > 100) {
			ctx.addIssue({ code: "custom", path: ["commissionValue"], message: "Máximo de 100%" });
		}
	});
type AgreementForm = z.infer<typeof agreementFormSchema>;

function AgreementDialog({ open, partner, onClose }: { open: boolean; partner: Lead; onClose: () => void }) {
	const notify = useNotify();
	const { data: users } = useGetUsersQuery();
	const [save, { isLoading }] = useUpdatePartnerAgreementMutation();
	const {
		control,
		handleSubmit,
		reset,
		formState: { errors },
	} = useForm<AgreementForm>({ resolver: zodResolver(agreementFormSchema) });

	useEffect(() => {
		if (open)
			reset({
				agreementType: partner.agreementType ?? "REFERRAL_ONLY",
				discountType: partner.discountType ?? "PERCENT",
				discountValue: partner.discountValue,
				discountMonths: partner.discountMonths,
				commissionType: partner.commissionType ?? "PERCENT",
				commissionValue: partner.commissionValue,
				commissionMonths: partner.commissionMonths,
				agreementNotes: partner.agreementNotes,
				referralDefaultOwnerId: partner.referralDefaultOwnerId,
			});
	}, [open, partner, reset]);

	const [agreementType, discountType, commissionType] = useWatch({
		control,
		name: ["agreementType", "discountType", "commissionType"],
	});
	const withDiscount = hasDiscount({ agreementType });
	const withCommission = hasCommission({ agreementType });

	const handleSave = async (values: AgreementForm) => {
		try {
			await save({
				id: partner.id,
				agreementType: values.agreementType,
				discountType: withDiscount ? (values.discountType ?? "PERCENT") : null,
				discountValue: withDiscount ? (values.discountValue ?? null) : null,
				discountMonths: withDiscount ? (values.discountMonths ?? null) : null,
				commissionType: withCommission ? (values.commissionType ?? "PERCENT") : null,
				commissionValue: withCommission ? (values.commissionValue ?? null) : null,
				commissionMonths: withCommission ? (values.commissionMonths ?? null) : null,
				agreementNotes: values.agreementNotes?.trim() || null,
				referralDefaultOwnerId: values.referralDefaultOwnerId || null,
			}).unwrap();
			notify.success("Acordo salvo");
			onClose();
		} catch (error) {
			notify.apiError(error);
		}
	};

	const money = { input: { startAdornment: <InputAdornment position="start">R$</InputAdornment> } };
	const pct = { input: { endAdornment: <InputAdornment position="end">%</InputAdornment> } };

	return (
		<Dialog open={open} onClose={isLoading ? undefined : onClose} maxWidth="sm" data-cy="agreement-dialog">
			<DialogTitle onClose={onClose} subtitle={partner.companyName ?? partner.name}>
				Acordo do parceiro
			</DialogTitle>
			<DialogContent>
				<form id={FORM_ID} onSubmit={handleSubmit(handleSave)} noValidate>
					<GridForm>
						<RHFSelect
							className="col-span-12"
							control={control}
							name="agreementType"
							label="Tipo de acordo*"
							emptyLabel={false}
							options={Object.entries(AGREEMENT_LABELS).map(([value, label]) => ({ label, value }))}
							disabled={isLoading}
						/>
						{withDiscount && (
							<>
								<RHFSelect
									className="col-span-12 md:col-span-4"
									control={control}
									name="discountType"
									label="Desconto em"
									emptyLabel={false}
									options={[
										{ label: "Percentual", value: "PERCENT" },
										{ label: "Valor (R$/mês)", value: "FIXED" },
									]}
									disabled={isLoading}
								/>
								<RHFTextField
									className="col-span-6 md:col-span-4"
									control={control}
									name="discountValue"
									label="Desconto para o indicado*"
									type="number"
									disabled={isLoading}
									error={!!errors.discountValue}
									helperText={errors.discountValue?.message}
									slotProps={discountType === "FIXED" ? money : pct}
								/>
								<RHFTextField
									className="col-span-6 md:col-span-4"
									control={control}
									name="discountMonths"
									label="Por quantos meses"
									type="number"
									disabled={isLoading}
									error={!!errors.discountMonths}
									helperText={errors.discountMonths?.message ?? "Ex.: 12 (primeiro ano)"}
								/>
							</>
						)}
						{withCommission && (
							<>
								<RHFSelect
									className="col-span-12"
									control={control}
									name="commissionType"
									label="Remuneração"
									emptyLabel={false}
									options={Object.entries(COMMISSION_TYPE_LABELS).map(([value, label]) => ({ label, value }))}
									disabled={isLoading}
								/>
								<RHFTextField
									className={`col-span-12 ${commissionType === "FIXED" ? "" : "md:col-span-6"}`}
									control={control}
									name="commissionValue"
									label="Valor da remuneração*"
									type="number"
									disabled={isLoading}
									error={!!errors.commissionValue}
									helperText={errors.commissionValue?.message}
									slotProps={commissionType === "PERCENT" ? pct : money}
								/>
								{commissionType !== "FIXED" && (
									<RHFTextField
										className="col-span-12 md:col-span-6"
										control={control}
										name="commissionMonths"
										label="Por quantos meses"
										type="number"
										disabled={isLoading}
										error={!!errors.commissionMonths}
										helperText={errors.commissionMonths?.message ?? "Vazio: recorrente (valor por mês)"}
									/>
								)}
							</>
						)}
						<RHFSelect
							className="col-span-12"
							control={control}
							name="referralDefaultOwnerId"
							label="Responsável padrão pelas indicações"
							emptyLabel="Quem cadastrar a indicação"
							options={(users?.data ?? []).filter((u) => u.active).map((u) => ({ label: u.name, value: u.id }))}
							disabled={isLoading}
							helperText="Lead novo indicado por este parceiro já entra com esse responsável."
						/>
						<RHFTextField
							className="col-span-12"
							control={control}
							name="agreementNotes"
							label="Observações do acordo"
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
				<Button type="submit" form={FORM_ID} loading={isLoading} data-cy="save-agreement">
					Salvar acordo
				</Button>
			</DialogActions>
		</Dialog>
	);
}

/** Card "Acordo" do parceiro: desconto para o indicado, remuneração e responsável padrão. */
export function AgreementCard({ partner }: { partner: Lead }) {
	const [open, setOpen] = useState(false);
	return (
		<InfoCard
			title="Acordo"
			info="Cada parceiro tem um acordo próprio. Desconto para o indicado e remuneração do parceiro são opcionais."
			action={
				<Button size="small" onClick={() => setOpen(true)} data-cy="edit-agreement">
					Editar
				</Button>
			}
		>
			<div className="grid grid-cols-2 gap-3">
				<DetailField
					className="col-span-2"
					label="Tipo"
					value={AGREEMENT_LABELS[partner.agreementType ?? "REFERRAL_ONLY"]}
				/>
				<DetailField className="col-span-2" label="Desconto para o indicado" value={describeDiscount(partner)} />
				<DetailField className="col-span-2" label="Remuneração do parceiro" value={describeCommission(partner)} />
				<DetailField className="col-span-2" label="Responsável padrão pelas indicações">
					{partner.referralDefaultOwner ? (
						<span className="inline-flex items-center gap-2">
							<UserAvatar user={partner.referralDefaultOwner} size={20} />
							{partner.referralDefaultOwner.name}
						</span>
					) : null}
				</DetailField>
				{partner.agreementNotes && (
					<DetailField className="col-span-2" label="Observações" value={partner.agreementNotes} />
				)}
			</div>
			<AgreementDialog open={open} partner={partner} onClose={() => setOpen(false)} />
		</InfoCard>
	);
}
