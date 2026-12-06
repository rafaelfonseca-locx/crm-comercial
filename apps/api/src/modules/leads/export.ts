import type { Prisma } from "@prisma/client";

const STAGE = {
	NEW: "Novo lead",
	QUALIFICATION: "Pré-atendimento",
	MEETING: "Reunião",
	TRIAL: "Trial",
	CLOSING: "Venda",
};
const STATUS = { OPEN: "Em aberto", WON: "Ganho", LOST: "Perdido", NURTURING: "Em nutrição" };
const TEMPERATURE = { COLD: "Frio", WARM: "Morno", HOT: "Quente" };
const CYCLE = { MONTHLY: "Mensal", ANNUAL: "Anual" };

export type ExportLead = Prisma.LeadGetPayload<{
	include: {
		owner: { select: { name: true } };
		campaign: { select: { name: true } };
		referredBy: { select: { name: true; companyName: true } };
	};
}>;

/** Célula CSV: separador ";" (padrão do Excel em português), aspas quando preciso e sem fórmulas. */
export function csvCell(value: unknown): string {
	if (value === null || value === undefined) return "";
	let text = value instanceof Date ? value.toLocaleDateString("pt-BR") : String(value);
	// Texto começando com = + - @ vira fórmula no Excel: prefixa com apóstrofo
	if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
	return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const money = (value: Prisma.Decimal | null) =>
	value === null ? null : Number(value).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const COLUMNS: [string, (lead: ExportLead) => unknown][] = [
	["Id", (l) => l.id],
	["Nome", (l) => l.name],
	["Empresa", (l) => l.companyName],
	["E-mail", (l) => l.email],
	["Telefone", (l) => l.phone],
	["Etapa", (l) => STAGE[l.stage]],
	["Situação", (l) => STATUS[l.status]],
	["Responsável", (l) => l.owner?.name],
	["Temperatura", (l) => (l.temperature ? TEMPERATURE[l.temperature] : null)],
	["Plano", (l) => l.plan],
	["Ciclo", (l) => (l.billingCycle ? CYCLE[l.billingCycle] : null)],
	["Valor estimado (R$/mês)", (l) => money(l.estimatedValue)],
	["Mês previsto", (l) => (l.expectedCloseMonth ? l.expectedCloseMonth.toISOString().slice(0, 7) : null)],
	["Adiamentos", (l) => l.expectedCloseChanges],
	["Origem", (l) => l.source],
	["Campanha", (l) => l.campaign?.name],
	["Indicado por", (l) => l.referredBy?.companyName ?? l.referredBy?.name],
	["Motivo da perda", (l) => l.lostReason],
	["Criado em", (l) => l.createdAt],
	["Primeiro contato", (l) => l.firstContactAt],
	["Data de fechamento", (l) => l.wonAt],
	["Perdido em", (l) => l.lostAt],
	["Tags", (l) => l.tags.join(", ")],
];

/** Planilha da lista de leads. Começa com BOM para o Excel reconhecer os acentos. */
export function toCsv(leads: ExportLead[]) {
	const lines = [COLUMNS.map(([title]) => csvCell(title)).join(";")];
	for (const lead of leads) lines.push(COLUMNS.map(([, get]) => csvCell(get(lead))).join(";"));
	return `﻿${lines.join("\r\n")}\r\n`;
}
