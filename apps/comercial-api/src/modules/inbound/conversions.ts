/**
 * Quais conversões do RD Station viram negócio no CRM comercial.
 * A conta do RD é a mesma do CRM RE Patrimonial: os formulários de holding, a demonstração (Cal.com)
 * e o WhatsApp da holding são do RE e não entram aqui.
 */

/** Conversões que o CRM RE Patrimonial recebe (ver apps/api rdstation.service.ts e rdstation.mapper.ts). */
export const RE_PATRIMONIAL_CONVERSIONS = ["formulario-lp-re_patrimonial", "agendou_demonstracao", "botao-wpp-holding"];

const RE_PATTERN = /holding|re[-_ ]?patrimonial|demonstra/i;

/** Conversão de holding ou demonstração do RE Patrimonial. */
export function isRePatrimonialConversion(identifier: string | null | undefined) {
	if (!identifier) return false;
	const id = identifier.trim().toLowerCase();
	return RE_PATRIMONIAL_CONVERSIONS.includes(id) || RE_PATTERN.test(id);
}

/**
 * Lista configurada (Configurações › RD Station): só esses formulários criam negócio.
 * Lista vazia: todos, menos os do RE Patrimonial. Conversão sem identificador (formulário próprio do site) sempre entra.
 */
export function isCommercialConversion(identifier: string | null | undefined, allowed: string[]) {
	if (!identifier?.trim()) return true;
	const id = identifier.trim().toLowerCase();
	const list = allowed.map((a) => a.trim().toLowerCase()).filter(Boolean);
	if (list.length) return list.includes(id);
	return !isRePatrimonialConversion(id);
}
