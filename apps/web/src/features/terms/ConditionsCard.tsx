import { DetailField, InfoCard } from "@/features/leads/components/details/InfoCards";
import { BILLING_CYCLE_LABELS } from "@/features/leads/constants";
import type { Lead } from "@/store/api/@types/lead.types";
import { formatPrice } from "@/utils/formatters";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { Link as RouterLink } from "react-router";
import { formatLimit, formatPlanPrice, useTerms } from "./terms";

/** Diferença do valor negociado para a referência (campanha ou tabela). */
function describeDifference(negotiated: number, reference: number) {
	if (reference <= 0) return null;
	const diff = Math.round((negotiated - reference) * 100) / 100;
	if (Math.abs(diff) < 0.005) return { text: "Igual à referência", color: "text.secondary" };
	const pct = Math.round((Math.abs(diff) / reference) * 1000) / 10;
	return diff < 0
		? { text: `${formatPrice(-diff)}/mês abaixo (${pct.toLocaleString("pt-BR")}% de desconto)`, color: "warning.main" }
		: { text: `${formatPrice(diff)}/mês acima da referência`, color: "info.main" };
}

/**
 * Condições do plano escolhido no lead: o padrão da tabela, o preço da campanha e o valor negociado,
 * com a versão dos termos em vigor.
 */
export function ConditionsCard({ lead }: { lead: Lead }) {
	const { terms, quote } = useTerms();
	const planQuote = quote(lead.plan, lead.billingCycle, lead.campaignId);
	if (!lead.plan || !terms) return null;
	const general = terms.documents.find((d) => d.key === "GENERAL")?.current;
	const negotiated = lead.estimatedValue;
	const difference =
		negotiated !== null && planQuote?.price != null ? describeDifference(negotiated, planQuote.price) : null;

	return (
		<InfoCard
			title="Condições"
			info="Termos padrão do plano (Gestão › Termos) e quanto o valor do lead se afasta deles."
		>
			{!planQuote ? (
				<Typography variant="body2" color="text.secondary">
					O plano “{lead.plan}” não está na tabela atual.
				</Typography>
			) : (
				<div className="grid grid-cols-2 gap-3" data-cy="lead-conditions">
					<DetailField
						label="Plano"
						value={`${planQuote.plan.name} · ${BILLING_CYCLE_LABELS[planQuote.cycle].toLowerCase()}`}
					/>
					<DetailField
						label="Limites"
						value={`${formatLimit(planQuote.plan.maxUsers, "usuários")} · ${formatLimit(planQuote.plan.maxContracts, "contratos")}`}
					/>
					<DetailField label="Preço de tabela" value={formatPlanPrice(planQuote.listPrice)} />
					{planQuote.campaign && (
						<DetailField label={planQuote.campaign.name} value={formatPlanPrice(planQuote.campaign.price)} />
					)}
					<DetailField className="col-span-2" label={lead.status === "WON" ? "Valor fechado" : "Valor negociado"}>
						{negotiated !== null && (
							<div>
								<span className="tabular-nums">{formatPrice(negotiated)}/mês</span>
								{difference && (
									<Typography variant="caption" component="div" sx={{ color: difference.color }}>
										{difference.text}
									</Typography>
								)}
							</div>
						)}
					</DetailField>
					{planQuote.plan.support && <DetailField label="Suporte" value={planQuote.plan.support} />}
					<DetailField label="Termos">
						<Link component={RouterLink} to="/termos" underline="hover">
							{general ? `Versão ${general.version} e anexos` : "Ver termos"}
						</Link>
					</DetailField>
				</div>
			)}
		</InfoCard>
	);
}
