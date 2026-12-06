/** Partes da mensagem de WhatsApp que não dependem da IA (link com UTM, telefone, opt-out). */

export const slugify = (text: string) =>
	text
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");

/** Link com a convenção de UTMs da LocX: whatsapp / prospeccao / <servico>-<aaaa-mm>. */
export function outreachLink(base: string, serviceName: string | null, now = new Date()) {
	const url = new URL(base);
	const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
	url.searchParams.set("utm_source", "whatsapp");
	url.searchParams.set("utm_medium", "prospeccao");
	url.searchParams.set("utm_campaign", [serviceName ? slugify(serviceName) : "locx", month].join("-"));
	return url.toString();
}

/** Troca o marcador {{link}}; se a IA esqueceu o marcador, o link vai no fim. */
export function applyLink(message: string, link: string) {
	return message.includes("{{link}}") ? message.replaceAll("{{link}}", link) : `${message.trim()}\n${link}`;
}

/** Telefone no formato do WhatsApp (55 + DDD + número). Devolve null se não parecer um telefone brasileiro. */
export function whatsappNumber(phone: string | null | undefined) {
	const digits = (phone ?? "").replace(/\D/g, "");
	if (digits.length === 10 || digits.length === 11) return `55${digits}`;
	if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) return digits;
	return null;
}

const OPT_OUT = /\b(sair|pare|parar|remover|descadastr|n[aã]o quero|n[aã]o tenho interesse|me tira)/i;
const OPT_IN = /^(sim|pode|pode sim|claro|ok|quero|pode mandar|manda|aceito)\b/i;
const WRONG = /(n[aã]o sou|n[uú]mero errado|engano|n[aã]o conhe[cç]o)/i;

/** Sugere a situação do aceite a partir da resposta colada pelo vendedor (ele confirma na tela). */
export function classifyReply(text: string): "OPTED_IN" | "OPTED_OUT" | "WRONG_NUMBER" | null {
	const reply = text.trim();
	if (!reply) return null;
	if (WRONG.test(reply)) return "WRONG_NUMBER";
	if (OPT_OUT.test(reply)) return "OPTED_OUT";
	if (OPT_IN.test(reply)) return "OPTED_IN";
	return null;
}
