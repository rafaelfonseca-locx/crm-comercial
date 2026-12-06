import type { PricingModel } from "../../lib/db.js";
import { PRICING_FIELDS, PRICING_MODELS, type Pricing, type PricingFieldKey } from "../catalog/pricing.js";
import { PROPOSAL_MODELS } from "./proposal-models.js";

export const PROPOSAL_FIELDS = [
	{ key: "empresa", label: "Nome da empresa" },
	{ key: "cnpj", label: "CNPJ" },
	{ key: "contato", label: "Nome do contato" },
	{ key: "servico", label: "Serviço" },
	{ key: "valor", label: "Valor estimado do negócio" },
	{ key: "remuneracao", label: "Resumo da remuneração (campos do modelo de cobrança)" },
	{ key: "percentual", label: "% de fee por extenso" },
	{ key: "validade", label: "Validade (30 dias a partir de hoje)" },
	{ key: "executivo", label: "Nome do executivo" },
	{ key: "data", label: "Data de hoje" },
	{ key: "premissas", label: "Premissas comerciais do negócio" },
];

const GENERIC = [
	"Proposta Comercial",
	"{{servico}}",
	"Proposta válida até {{validade}}",
	"Prezado(a) {{contato}},",
	"Dando sequência às conversas anteriores, estamos felizes em apresentar a presente proposta. Nela você encontrará o escopo técnico e comercial para o serviço de {{servico}}.",
	"Esperamos atender às suas expectativas e estamos à disposição para qualquer dúvida ou esclarecimento.",
	"Atenciosamente, {{executivo}}",
	"ESCOPO",
	"{{premissas}}",
	"REMUNERAÇÃO",
	"{{remuneracao}}",
	"Esta proposta é válida por um período de 30 (trinta) dias.",
	"Simplificamos a complexidade da gestão imobiliária comercial.",
].join("\n");

export const defaultProposalTemplate = (serviceName: string) => PROPOSAL_MODELS[serviceName] ?? GENERIC;

const NUMBERS = [
	"zero",
	"um",
	"dois",
	"três",
	"quatro",
	"cinco",
	"seis",
	"sete",
	"oito",
	"nove",
	"dez",
	"onze",
	"doze",
	"treze",
	"quatorze",
	"quinze",
	"dezesseis",
	"dezessete",
	"dezoito",
	"dezenove",
	"vinte",
	"vinte e um",
	"vinte e dois",
	"vinte e três",
	"vinte e quatro",
	"vinte e cinco",
	"vinte e seis",
	"vinte e sete",
	"vinte e oito",
	"vinte e nove",
	"trinta",
];

const currency = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dateBR = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export function percentInWords(value?: number) {
	if (value === undefined || !Number.isFinite(value)) return "";
	const whole = Number.isInteger(value) && value <= 30 ? NUMBERS[value] : null;
	return `${value.toLocaleString("pt-BR")}% (${whole ?? value.toLocaleString("pt-BR")} por cento)`;
}

export function pricingSummary(model: PricingModel, pricing: Pricing) {
	const lines = PRICING_MODELS[model].fields
		.map((key: PricingFieldKey) => {
			const value = (pricing as Record<string, unknown>)[key];
			if (value === undefined || value === null || value === "") return null;
			const field = PRICING_FIELDS[key];
			const shown =
				field.kind === "currency"
					? currency(Number(value))
					: field.kind === "percent"
						? `${Number(value).toLocaleString("pt-BR")}%`
						: String(value);
			return `${field.label}: ${shown}`;
		})
		.filter(Boolean);
	return [`Modelo: ${PRICING_MODELS[model].label}`, ...lines].join("\n");
}

const escapeHtml = (text: string) =>
	text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type ProposalData = {
	company: { name: string; cnpj: string | null };
	contact: { name: string } | null;
	service: { name: string; pricingModel: PricingModel; proposalTemplate: string | null };
	owner: { name: string } | null;
	pricing: Pricing;
	amount: number;
	assumptions: string | null;
};

export function fillTemplate(template: string, data: ProposalData, now = new Date()) {
	const cnpj = data.company.cnpj?.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") ?? "";
	const values: Record<string, string> = {
		empresa: data.company.name,
		cnpj,
		contato: data.contact?.name ?? "",
		servico: data.service.name,
		valor: currency(data.amount),
		remuneracao: pricingSummary(data.service.pricingModel, data.pricing),
		percentual: percentInWords(data.pricing.feePercent),
		validade: dateBR(new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)),
		executivo: data.owner?.name ?? "",
		data: dateBR(now),
		premissas: data.assumptions ?? "",
	};
	return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_m, key: string) => values[key] ?? "");
}

/** Linha curta toda em maiúsculas vira título de seção; o resto vira parágrafo. */
const isHeading = (line: string) => line.length <= 60 && line === line.toUpperCase() && /[A-ZÀ-Ú]/.test(line);

/** Documento HTML para imprimir ou salvar em PDF a partir do navegador. */
export function renderProposalHtml(data: ProposalData, now = new Date()) {
	const template = data.service.proposalTemplate ?? defaultProposalTemplate(data.service.name);
	const lines = fillTemplate(template, data, now)
		.split("\n")
		.map((l) => l.trim())
		.filter(Boolean);
	const [title, subtitle, ...rest] = lines;
	const body = rest
		.map((line) => (isHeading(line) ? `<h2>${escapeHtml(line)}</h2>` : `<p>${escapeHtml(line)}</p>`))
		.join("\n");
	return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(`Proposta ${data.service.name} - ${data.company.name}`)}</title>
<style>
	body { font-family: Inter, system-ui, sans-serif; color: #1f2937; max-width: 780px; margin: 0 auto; padding: 32px 24px; line-height: 1.55; }
	header { background: #0b2545; color: #fff; padding: 32px; border-radius: 12px; margin-bottom: 28px; }
	header h1 { margin: 0; font-size: 32px; }
	header .sub { font-size: 18px; opacity: .9; margin-top: 4px; }
	header .client { margin-top: 16px; font-size: 14px; opacity: .85; }
	h2 { font-size: 15px; letter-spacing: .04em; color: #0b2545; border-bottom: 2px solid #e5e7eb; padding-bottom: 4px; margin-top: 28px; }
	p { margin: 8px 0; white-space: pre-line; }
	.toolbar { position: sticky; top: 0; background: #fff; padding: 8px 0 16px; text-align: right; }
	.toolbar button { background: #0b2545; color: #fff; border: 0; border-radius: 6px; padding: 8px 16px; font-size: 14px; cursor: pointer; }
	@media print { .toolbar { display: none; } body { padding: 0; } header { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
</head>
<body>
<div class="toolbar"><button onclick="window.print()">Imprimir / salvar em PDF</button></div>
<header>
	<h1>${escapeHtml(title ?? "Proposta Comercial")}</h1>
	<div class="sub">${escapeHtml(subtitle ?? data.service.name)}</div>
	<div class="client">${escapeHtml(data.company.name)}${data.company.cnpj ? ` · CNPJ ${escapeHtml(fillTemplate("{{cnpj}}", data, now))}` : ""} · ${escapeHtml(dateBR(now))}</div>
</header>
${body}
</body>
</html>`;
}
