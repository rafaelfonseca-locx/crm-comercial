import type { BillingCycle } from "@/store/api/@types/lead.types";
import type { CommercialTerms, PaymentMethod, PlanTerms, TermsOverview } from "@/store/api/@types/terms.types";
import { useGetTermsQuery } from "@/store/api/hooks";
import { formatPrice } from "@/utils/formatters";
import { useCallback, useEffect, useRef } from "react";

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
	CARD: "Cartão de crédito",
	PIX: "Pix",
	BOLETO: "Boleto",
};

export const formatLimit = (value: number | null, unit: string) =>
	value === null ? `${unit[0].toUpperCase()}${unit.slice(1)} sob medida` : `${value} ${unit}`;

/** "R$ 490/mês" ou "Sob consulta" */
export const formatPlanPrice = (value: number | null) =>
	value === null ? "Sob consulta" : `${formatPrice(value)}/mês`;

export type PlanQuote = {
	plan: PlanTerms;
	cycle: BillingCycle;
	/** Preço de tabela no ciclo (null = sob consulta) */
	listPrice: number | null;
	/** Preço especial da campanha do lead, quando houver */
	campaign: { id: number; name: string; price: number } | null;
	/** Referência para a negociação: campanha, senão tabela */
	price: number | null;
};

/** Preço de referência de um plano no ciclo, considerando o preço especial da campanha. */
export function quotePlan(
	terms: TermsOverview | undefined,
	planName: string | null | undefined,
	cycle: BillingCycle | null | undefined,
	campaignId?: number | null,
): PlanQuote | null {
	const plan = terms?.plans.find((p) => p.name === planName);
	if (!plan) return null;
	const billingCycle = cycle ?? "MONTHLY";
	const listPrice = billingCycle === "ANNUAL" ? plan.annualPrice : plan.monthlyPrice;
	const campaign = campaignId ? terms?.campaigns.find((c) => c.id === campaignId) : undefined;
	const special = campaign?.prices.find((p) => p.planName === plan.name && p.billingCycle === billingCycle);
	return {
		plan,
		cycle: billingCycle,
		listPrice,
		campaign: campaign && special ? { id: campaign.id, name: campaign.name, price: special.price } : null,
		price: special?.price ?? listPrice,
	};
}

/** Opções de plano para os selects; mantém um plano antigo do lead que saiu da tabela. */
export function planOptions(plans: PlanTerms[], current?: string | null) {
	const options = plans.map((p) => ({ label: p.name, value: p.name }));
	return current && !plans.some((p) => p.name === current) ? [...options, { label: current, value: current }] : options;
}

/** "Tabela: R$ 392/mês · Black Friday 2026: R$ 313,60/mês" */
export function describeQuote(quote: PlanQuote | null) {
	if (!quote) return null;
	const table = `Tabela: ${formatPlanPrice(quote.listPrice)}`;
	return quote.campaign ? `${table} · ${quote.campaign.name}: ${formatPlanPrice(quote.campaign.price)}` : table;
}

/** Termos padrão: todos os planos, documentos, regras e preços de campanha (cache compartilhado). */
export function useTerms() {
	const { data, ...rest } = useGetTermsQuery();
	const terms = data?.data;
	const quote = useCallback(
		(plan: string | null | undefined, cycle: BillingCycle | null | undefined, campaignId?: number | null) =>
			quotePlan(terms, plan, cycle, campaignId),
		[terms],
	);
	return { terms, plans: terms?.plans ?? [], quote, ...rest };
}

/**
 * Preenche o valor mensal com o preço de referência quando plano, ciclo ou campanha mudam.
 * Não sobrescreve o valor já negociado do lead ao abrir o formulário (`savedKey`).
 */
export function usePriceAutofill({
	active,
	plan,
	cycle,
	campaignId,
	savedKey,
	onPrice,
}: {
	active: boolean;
	plan: string | null | undefined;
	cycle: BillingCycle | null | undefined;
	campaignId: number | null | undefined;
	/** Chave do plano já salvo com valor (de `priceKey`), ou null para preencher logo */
	savedKey: string | null;
	onPrice: (price: number) => void;
}) {
	const { quote } = useTerms();
	const lastKey = useRef<string | null>(null);
	useEffect(() => {
		if (active) lastKey.current = savedKey;
	}, [active, savedKey]);
	useEffect(() => {
		if (!active) return;
		const key = priceKey(plan, cycle, campaignId);
		const price = quote(plan, cycle, campaignId)?.price ?? null;
		if (price === null || key === lastKey.current) return;
		lastKey.current = key;
		onPrice(price);
	}, [active, plan, cycle, campaignId, quote, onPrice]);
}

export const priceKey = (
	plan: string | null | undefined,
	cycle: BillingCycle | null | undefined,
	campaignId: number | null | undefined,
) => `${plan ?? ""}|${cycle ?? "MONTHLY"}|${campaignId ?? ""}`;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const days = (n: number) => count(n, "dia", "dias");

/** Regras comerciais em frases curtas, agrupadas como no Anexo III. */
export function describeCommercialTerms(rules: CommercialTerms) {
	const payment = [
		rules.monthlyRecurringCard && "mensal recorrente no cartão",
		rules.annualRecurringCard && "anual recorrente no cartão",
		(rules.annualUpfrontPix || rules.annualUpfrontCard) &&
			`anual à vista (${[rules.annualUpfrontPix && "Pix", rules.annualUpfrontCard && "cartão"].filter(Boolean).join(" ou ")})`,
	].filter(Boolean) as string[];
	return [
		{
			title: "Pagamento",
			items: [
				`Preferencial: ${PAYMENT_METHOD_LABELS[rules.preferredPaymentMethod].toLowerCase()}`,
				`Opções: ${payment.join(", ")}`,
			],
		},
		{
			title: "Reajuste",
			items: [
				rules.adjustmentEveryMonths === 12
					? `Anual pelo ${rules.adjustmentIndex}`
					: `A cada ${count(rules.adjustmentEveryMonths, "mês", "meses")} pelo ${rules.adjustmentIndex}`,
			],
		},
		{
			title: "Renovação",
			items: [
				rules.autoRenewal ? "Anual automática" : "Sem renovação automática",
				`Aviso ${days(rules.renewalNoticeDays)} antes do fim do ciclo`,
				`Pedido para não renovar entre ${rules.optOutFromDays} e ${days(rules.optOutUntilDays)} antes`,
			],
		},
		{
			title: "Cancelamento",
			items: [
				`Mensal: ${rules.monthlyCancelPenalty ? "com multa" : "sem multa"}, com aviso de ${count(rules.monthlyCancelNoticeBusinessDays, "dia útil", "dias úteis")}`,
				`Anual: ${rules.annualRefund ? "com reembolso proporcional" : "sem reembolso"}`,
			],
		},
		{
			title: "Mudança de plano",
			items: [
				rules.upgradeProRata ? "Upgrade a qualquer momento, pro rata" : "Upgrade no ciclo seguinte",
				rules.downgradeNextCycle ? "Downgrade no ciclo seguinte" : "Downgrade imediato",
			],
		},
	];
}
