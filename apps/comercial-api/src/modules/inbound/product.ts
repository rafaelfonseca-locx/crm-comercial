/**
 * Campo "produto" que o próprio formulário manda (campo oculto preenchido pelo script do site,
 * ver docs/tracking/locx-tracking.js). Decide para qual CRM o lead vai, sem precisar listar formulários:
 * - patrimonial: CRM RE Patrimonial (holding, gestão de imóveis da família)
 * - corporativo: CRM comercial (serviços B2B)
 * - conteudo: material, e-book, calculadora. Não cria lead em nenhum dos dois, só entra no histórico.
 * Sem o campo, vale a regra antiga (lista de formulários em Configurações).
 * Este arquivo existe igual em apps/api e apps/comercial-api.
 */
export type LeadProduct = "patrimonial" | "corporativo" | "conteudo";

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);

const FIELD = /^(cf_)?produto(_locx)?$/i;

export function normalizeProduct(value: unknown): LeadProduct | null {
	const text = (Array.isArray(value) ? value[0] : value)?.toString().trim().toLowerCase();
	if (!text) return null;
	if (/conte[uú]do|material|e-?book|calculadora/.test(text)) return "conteudo";
	if (/patrimon|holding|fam[ií]lia|^re$/.test(text)) return "patrimonial";
	if (/corporat|comercial|empresa|b2b/.test(text)) return "corporativo";
	return null;
}

function fromDict(dict: unknown): LeadProduct | null {
	if (!isDict(dict)) return null;
	for (const [key, value] of Object.entries(dict)) if (FIELD.test(key)) return normalizeProduct(value);
	return null;
}

/**
 * Produto da conversão: primeiro o que veio no formulário desta conversão (last_conversion.content),
 * depois o campo direto no corpo e, por último, o campo personalizado do contato no RD.
 */
export function productOf(raw: Dict): LeadProduct | null {
	const conversion = isDict(raw.last_conversion) ? raw.last_conversion : raw.first_conversion;
	const content = isDict(conversion) ? conversion.content : undefined;
	return fromDict(content) ?? fromDict(raw) ?? fromDict(raw.custom_fields);
}
