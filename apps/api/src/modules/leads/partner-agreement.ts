/**
 * Acordo do parceiro: desconto para o indicado e remuneração do parceiro, ambos opcionais.
 * Sem dependência de banco, para ser testado isoladamente.
 */

export type AgreementType = "REFERRAL_ONLY" | "DISCOUNT" | "COMMISSION" | "DISCOUNT_AND_COMMISSION";
export type AmountType = "PERCENT" | "FIXED";
export type CommissionType = "PERCENT" | "FIXED" | "SUBSCRIPTION_DISCOUNT";

export type Agreement = {
	agreementType: AgreementType | null;
	discountType: AmountType | null;
	discountValue: number | null;
	commissionType: CommissionType | null;
	commissionValue: number | null;
	commissionMonths: number | null;
};

export const hasDiscount = (a: Pick<Agreement, "agreementType">) =>
	a.agreementType === "DISCOUNT" || a.agreementType === "DISCOUNT_AND_COMMISSION";

export const hasCommission = (a: Pick<Agreement, "agreementType">) =>
	a.agreementType === "COMMISSION" || a.agreementType === "DISCOUNT_AND_COMMISSION";

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Valores da venda indicada a partir do acordo e do valor mensal fechado (de tabela):
 * - desconto: percentual sobre a mensalidade ou valor fixo por mês (nunca maior que a mensalidade);
 * - remuneração: percentual da mensalidade já com desconto, valor fixo por venda ou desconto (R$/mês)
 *   na assinatura do parceiro; percentual e desconto na assinatura multiplicam pelos meses do acordo
 *   (sem meses, é recorrente e o valor fica por mês).
 */
export function calculateReferral(agreement: Agreement, monthlyValue: number | null) {
	let referralDiscount: number | null = null;
	if (hasDiscount(agreement) && agreement.discountValue !== null) {
		if (agreement.discountType === "FIXED") {
			referralDiscount =
				monthlyValue === null ? agreement.discountValue : Math.min(agreement.discountValue, monthlyValue);
		} else if (monthlyValue !== null) {
			referralDiscount = round2((monthlyValue * agreement.discountValue) / 100);
		}
	}

	if (!hasCommission(agreement) || agreement.commissionValue === null) {
		return { referralDiscount, commissionAmount: null, commissionStatus: "NOT_APPLICABLE" as const };
	}
	const months = agreement.commissionMonths ?? 1;
	let commissionAmount: number | null = null;
	if (agreement.commissionType === "FIXED") commissionAmount = agreement.commissionValue;
	else if (agreement.commissionType === "SUBSCRIPTION_DISCOUNT") commissionAmount = agreement.commissionValue * months;
	else if (monthlyValue !== null) {
		const paid = Math.max(monthlyValue - (referralDiscount ?? 0), 0);
		commissionAmount = round2(((paid * agreement.commissionValue) / 100) * months);
	}
	return { referralDiscount, commissionAmount, commissionStatus: "PENDING" as const };
}
