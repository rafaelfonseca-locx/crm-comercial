/**
 * Origem dos leads (tracking): UTMs, página e conversão.
 * Aceita o formato do webhook do RD Station (`first_conversion`/`last_conversion` com `conversion_origin`)
 * e campos simples de formulário (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `page`).
 *
 * Convenção LocX para links e formulários (tudo minúsculo, palavras separadas por hífen):
 * - utm_source: de onde veio (google, linkedin, instagram, rd-email, whatsapp, feira-<nome>, parceiro-<nome>)
 * - utm_medium: tipo de mídia (cpc, organico, email, prospeccao, evento, indicacao)
 * - utm_campaign: <servico>-<publico>-<aaaa-mm> (ex.: recovery-varejo-2026-12)
 * - utm_content: peça ou variação (ex.: video-1, banner-b)
 */

export type Touch = {
	source: string | null;
	medium: string | null;
	campaign: string | null;
	content: string | null;
	term: string | null;
	page: string | null;
	conversion: string | null;
};

type Dict = Record<string, unknown>;
const PRODUCT_FIELD = /^(cf_)?produto(_locx)?$/i;
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);

function str(...values: unknown[]): string | null {
	for (const value of values) {
		if (typeof value === "string" && value.trim() && value.trim().toLowerCase() !== "null")
			return value.trim().slice(0, 300);
	}
	return null;
}

const pick = (obj: unknown, path: string): unknown =>
	path.split(".").reduce<unknown>((acc, key) => (isDict(acc) ? acc[key] : undefined), obj);

/** Lê os UTMs que vierem na URL da página (?utm_source=...), quando o formulário só manda a página. */
function fromUrl(page: string | null) {
	if (!page) return {};
	try {
		const params = new URL(page).searchParams;
		return {
			source: params.get("utm_source"),
			medium: params.get("utm_medium"),
			campaign: params.get("utm_campaign"),
			content: params.get("utm_content"),
			term: params.get("utm_term"),
		};
	} catch {
		return {};
	}
}

/** Página sem os parâmetros (para agrupar no painel). */
export function cleanPage(page: string | null) {
	if (!page) return null;
	try {
		const url = new URL(page);
		return `${url.host}${url.pathname}`.replace(/\/$/, "").slice(0, 300);
	} catch {
		return page.split("?")[0].slice(0, 300);
	}
}

function touchFromConversion(conversion: unknown): Touch | null {
	if (!isDict(conversion)) return null;
	const origin = pick(conversion, "conversion_origin");
	const page = str(
		pick(conversion, "content.url"),
		pick(conversion, "content.page"),
		pick(conversion, "content.traffic_source"),
	);
	const url = fromUrl(page);
	const touch: Touch = {
		source: str(pick(origin, "source"), url.source),
		medium: str(pick(origin, "medium"), url.medium),
		campaign: str(pick(origin, "campaign"), url.campaign),
		content: str(pick(origin, "content"), url.content),
		term: str(pick(origin, "term"), url.term),
		page: cleanPage(page),
		conversion: str(
			pick(conversion, "content.identificador"),
			pick(conversion, "content.conversion_identifier"),
			pick(conversion, "source"),
		),
	};
	return Object.values(touch).some(Boolean) ? touch : null;
}

/**
 * Pontos de contato de um lead: no RD, a primeira e a última conversão; em formulário simples, um só.
 * Devolve do mais antigo para o mais recente.
 */
export function touchesFromPayload(raw: Dict): Touch[] {
	const first = touchFromConversion(raw.first_conversion);
	const last = touchFromConversion(raw.last_conversion);
	if (first || last) {
		if (first && last && JSON.stringify(first) === JSON.stringify(last)) return [first];
		return [first, last].filter((t): t is Touch => !!t);
	}
	const page = str(raw.page, raw.page_url, raw.url, raw.landing_page);
	const url = fromUrl(page);
	const touch: Touch = {
		source: str(raw.utm_source, url.source),
		medium: str(raw.utm_medium, url.medium),
		campaign: str(raw.utm_campaign, url.campaign),
		content: str(raw.utm_content, url.content),
		term: str(raw.utm_term, url.term),
		page: cleanPage(page),
		conversion: str(raw.conversion, raw.conversion_identifier, raw.form),
	};
	return Object.values(touch).some(Boolean) ? [touch] : [];
}

/** Texto curto da origem: "google / cpc · recovery-varejo-2026-12". */
export function touchLabel(touch: Pick<Touch, "source" | "medium" | "campaign"> | null | undefined) {
	if (!touch) return "Sem origem";
	const head = [touch.source, touch.medium].filter(Boolean).join(" / ");
	return [head, touch.campaign].filter(Boolean).join(" · ") || "Sem origem";
}

/** Converte o lead do webhook do RD Station para os campos da entrada de leads. */
export function fromRdLead(raw: Dict) {
	const conversion = isDict(raw.last_conversion)
		? raw.last_conversion
		: isDict(raw.first_conversion)
			? raw.first_conversion
			: {};
	const content = (pick(conversion, "content") as Dict | undefined) ?? {};
	const custom = isDict(raw.custom_fields) ? raw.custom_fields : {};
	const findCustom = (pattern: RegExp) => {
		// O campo "produto" (patrimonial/corporativo) é da triagem, não o serviço de interesse
		for (const [key, value] of Object.entries({ ...custom, ...content }))
			if (pattern.test(key) && !PRODUCT_FIELD.test(key)) return str(Array.isArray(value) ? value.join(", ") : value);
		return null;
	};
	return {
		company: str(raw.company, raw.company_name, content.empresa) ?? str(raw.name, raw.email) ?? "Empresa sem nome",
		cnpj: findCustom(/cnpj/i),
		segment: str(raw.segment) ?? findCustom(/segment|setor|ramo/i),
		contactName: str(raw.name, content.nome, content.name),
		phone: str(raw.mobile_phone, raw.personal_phone, raw.phone, content.telefone),
		email: str(raw.email)?.toLowerCase() ?? null,
		service: findCustom(/servi[cç]o|solu[cç][aã]o|interesse|produto/i),
		message: findCustom(/mensagem|message|duvida|dúvida/i),
		source: "RD Station",
		jobTitle: str(raw.job_title, content.cargo),
		website: str(raw.website, raw.company_site),
		city: str(raw.city),
	};
}

export function extractLeads(payload: unknown): Dict[] {
	if (Array.isArray(payload)) return payload.filter(isDict);
	if (!isDict(payload)) return [];
	if (Array.isArray(payload.leads)) return payload.leads.filter(isDict);
	if (isDict(payload.lead)) return [payload.lead];
	return [payload];
}

export const isRdLead = (raw: Dict) => isDict(raw.first_conversion) || isDict(raw.last_conversion) || "uuid" in raw;
