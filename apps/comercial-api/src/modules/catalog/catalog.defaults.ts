import type { PricingModel } from "../../lib/db.js";

/**
 * Catálogo inicial (M2), tirado dos 15 modelos de proposta enviados pela Joyce.
 * Não existe tabela padrão de valores: os números abaixo são o padrão sugerido e o executivo ajusta no negócio.
 * Linhas de serviço seguem as abas da planilha (BPO entra em Professional Services, com o Secondment).
 */
export type DefaultService = {
	name: string;
	line: string;
	pricingModel: PricingModel;
	defaultPricing: Record<string, unknown>;
	description?: string;
};

export const SERVICE_LINES = [
	"Renegociação",
	"Recovery",
	"Expansão",
	"Laudos e Broker",
	"Sistema",
	"BI",
	"GFI",
	"Professional Services",
	"Outros",
] as const;

export const DEFAULT_SERVICES: DefaultService[] = [
	{
		name: "Renegociação",
		line: "Renegociação",
		pricingModel: "SUCCESS_FEE",
		defaultPricing: {},
		description:
			"X% sobre até 24 meses de benefício. Fee em 4 a 10 parcelas conforme os meses negociados (1 a 12 meses = 4; 24 = 10).",
	},
	{
		name: "Renovação",
		line: "Renegociação",
		pricingModel: "UNIT_PRICE",
		defaultPricing: {},
		description: "R$ X por unidade; R$ 600 por unidade quando vem junto da Renegociação ou do Recovery.",
	},
	{
		name: "Recovery Audit",
		line: "Recovery",
		pricingModel: "SUCCESS_FEE",
		defaultPricing: { feePercent: 18 },
	},
	{ name: "Revenue Assurance", line: "Recovery", pricingModel: "SUCCESS_FEE", defaultPricing: { feePercent: 18 } },
	{ name: "Auditoria de Torres", line: "Recovery", pricingModel: "SUCCESS_FEE", defaultPricing: { feePercent: 20 } },
	{
		name: "Auditoria de IPTU",
		line: "Recovery",
		pricingModel: "MINIMUM_PLUS_FEE",
		defaultPricing: { minimumValue: 18_000, feePercent: 15 },
	},
	{
		name: "Auditoria de Vendas",
		line: "Recovery",
		pricingModel: "MONTHLY_PLUS_FEE",
		defaultPricing: { monthlyValue: 9_500, feePercent: 15 },
	},
	{
		name: "Gestão e Ressarcimento",
		line: "Recovery",
		pricingModel: "UNIT_PRICE",
		defaultPricing: { unitPrice: 460 },
		description: "Contas de consumo: R$ 460 por serviço (R$ 430 em lote).",
	},
	{
		name: "Guias de IPTU",
		line: "Recovery",
		pricingModel: "UNIT_PRICE",
		defaultPricing: { unitsQty: 1, unitPrice: 5_000 },
		description: "R$ 5.000 em 3 parcelas.",
	},
	{
		name: "Expansão",
		line: "Expansão",
		pricingModel: "SUCCESS_FEE",
		defaultPricing: {},
		description: "Comissão do proprietário ou 1 aluguel bruto.",
	},
	{
		name: "Avaliação Imobiliária",
		line: "Laudos e Broker",
		pricingModel: "UNIT_PRICE",
		defaultPricing: {},
		description: "Por metragem, de R$ 800 a R$ 12.000 por laudo.",
	},
	{ name: "Broker Opinion", line: "Laudos e Broker", pricingModel: "UNIT_PRICE", defaultPricing: {} },
	{ name: "Laudo técnico", line: "Laudos e Broker", pricingModel: "UNIT_PRICE", defaultPricing: {} },
	{
		name: "Sistema LocX RE",
		line: "Sistema",
		pricingModel: "SETUP_MONTHLY_TERM",
		defaultPricing: { setupValue: 43_200, monthlyValue: 13_000, months: 36 },
	},
	{
		name: "Customização",
		line: "Sistema",
		pricingModel: "MONTHLY_BY_SCENARIO",
		defaultPricing: {},
		description: "Ainda sem modelo de proposta: mensalidade, como na planilha.",
	},
	{
		name: "BI",
		line: "BI",
		pricingModel: "MONTHLY_BY_SCENARIO",
		defaultPricing: {},
		description: "Ainda sem modelo de proposta: mensalidade, como na planilha.",
	},
	{
		name: "GFI",
		line: "GFI",
		pricingModel: "FIXED_FEE",
		defaultPricing: {},
		description: "Forma de cobrança a definir.",
	},
	{
		name: "Secondment",
		line: "Professional Services",
		pricingModel: "MONTHLY_BY_SCENARIO",
		defaultPricing: {
			months: 3,
			scenarios: [
				{ label: "Full time", monthlyValue: 18_152 },
				{ label: "Visitas", monthlyValue: 9_253 },
			],
		},
		description: "Mínimo de 90 dias.",
	},
	{ name: "BPO", line: "Professional Services", pricingModel: "MONTHLY_BY_SCENARIO", defaultPricing: {} },
	{
		name: "Venda de Ativos",
		line: "Outros",
		pricingModel: "TIERED_PERCENT",
		defaultPricing: {},
		description: "De 5% a 3% conforme o valor do imóvel.",
	},
	{
		name: "Cobrança Amigável",
		line: "Outros",
		pricingModel: "TIERED_PERCENT",
		defaultPricing: {},
		description: "De 10% a 20% conforme os dias de atraso.",
	},
	{
		name: "Reforma Tributária",
		line: "Outros",
		pricingModel: "SUCCESS_FEE",
		defaultPricing: {},
		description: "Ainda sem modelo de proposta: % de fee ou fee fixo.",
	},
	{ name: "Averbação", line: "Outros", pricingModel: "FIXED_FEE", defaultPricing: {} },
	{
		name: "Outros serviços",
		line: "Outros",
		pricingModel: "FIXED_FEE",
		defaultPricing: {},
		description:
			"Pedidos pontuais sem serviço próprio no catálogo (ex.: troca de fiador, sublocação). Descreva nas premissas.",
	},
];
