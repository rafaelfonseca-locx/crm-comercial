import type {
	CommissionStatus,
	CommissionType,
	PartnerAgreement,
	PartnerAgreementType,
} from "@/store/api/@types/lead.types";
import { formatCurrency } from "@/utils/formatters";

export const AGREEMENT_LABELS: Record<PartnerAgreementType, string> = {
	REFERRAL_ONLY: "Só indicação",
	DISCOUNT: "Desconto para o indicado",
	COMMISSION: "Remuneração do parceiro",
	DISCOUNT_AND_COMMISSION: "Desconto e remuneração",
};

export const COMMISSION_TYPE_LABELS: Record<CommissionType, string> = {
	PERCENT: "% da mensalidade do indicado",
	FIXED: "Valor fixo por venda",
	SUBSCRIPTION_DISCOUNT: "Desconto na assinatura do parceiro (R$/mês)",
};

export const COMMISSION_STATUS_META: Record<
	CommissionStatus,
	{ label: string; color: "default" | "warning" | "success" }
> = {
	NOT_APPLICABLE: { label: "Não se aplica", color: "default" },
	PENDING: { label: "Pendente", color: "warning" },
	PAID: { label: "Paga", color: "success" },
};

export const hasDiscount = (a: Pick<PartnerAgreement, "agreementType">) =>
	a.agreementType === "DISCOUNT" || a.agreementType === "DISCOUNT_AND_COMMISSION";

export const hasCommission = (a: Pick<PartnerAgreement, "agreementType">) =>
	a.agreementType === "COMMISSION" || a.agreementType === "DISCOUNT_AND_COMMISSION";

const months = (n: number | null, recurring: string) => (n ? ` por ${n} ${n === 1 ? "mês" : "meses"}` : recurring);

/** Ex.: "10% por 12 meses". Null quando o acordo não tem desconto. */
export function describeDiscount(a: PartnerAgreement) {
	if (!hasDiscount(a) || a.discountValue === null) return null;
	const value = a.discountType === "FIXED" ? `${formatCurrency(a.discountValue)}/mês` : `${a.discountValue}%`;
	return `${value}${months(a.discountMonths, "")}`;
}

/** Ex.: "20% da mensalidade por 12 meses". Null quando o acordo não tem remuneração. */
export function describeCommission(a: PartnerAgreement) {
	if (!hasCommission(a) || a.commissionValue === null) return null;
	if (a.commissionType === "FIXED") return `${formatCurrency(a.commissionValue)} por venda`;
	if (a.commissionType === "SUBSCRIPTION_DISCOUNT") {
		return `${formatCurrency(a.commissionValue)}/mês de desconto na assinatura${months(a.commissionMonths, " (recorrente)")}`;
	}
	return `${a.commissionValue}% da mensalidade${months(a.commissionMonths, " (recorrente)")}`;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Mesma regra da API (partner-agreement.ts): desconto sobre o valor mensal de tabela; remuneração
 * percentual sobre a mensalidade já com desconto, multiplicada pelos meses do acordo (sem meses, por mês).
 */
export function calculateReferral(agreement: PartnerAgreement, monthlyValue: number | null) {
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
		return { referralDiscount, commissionAmount: null };
	}
	const m = agreement.commissionMonths ?? 1;
	let commissionAmount: number | null = null;
	if (agreement.commissionType === "FIXED") commissionAmount = agreement.commissionValue;
	else if (agreement.commissionType === "SUBSCRIPTION_DISCOUNT") commissionAmount = agreement.commissionValue * m;
	else if (monthlyValue !== null) {
		commissionAmount = round2(
			((Math.max(monthlyValue - (referralDiscount ?? 0), 0) * agreement.commissionValue) / 100) * m,
		);
	}
	return { referralDiscount, commissionAmount };
}
