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

/**
 * Cabeçalho que o WhatsApp põe ao copiar ou exportar mensagens:
 * "[10:32, 08/12/2026] Marina: oi" ou "08/12/2026 10:32 - Marina: oi".
 */
const WA_HEADER =
	/^\s*(?:\[\d{1,2}:\d{2}(?::\d{2})?,? \d{1,2}\/\d{1,2}\/\d{2,4}\]|\d{1,2}\/\d{1,2}\/\d{2,4},? \d{1,2}:\d{2}(?::\d{2})? -)\s*([^:]{1,60}):\s?(.*)$/;

const normalizeName = (name: string) =>
	name
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.trim()
		.toLowerCase()
		.split(/\s+/)[0] ?? "";

/**
 * Separa o texto colado em mensagens. Linhas sem cabeçalho continuam a mensagem anterior.
 * Se vier com cabeçalho e o nome do contato bater, fica só o que o contato escreveu
 * (a nossa própria mensagem tem "responder sair" e enganaria a sugestão).
 */
export function replyMessages(text: string, contactName?: string | null): string[] {
	const messages: { author: string | null; text: string }[] = [];
	for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
		const header = WA_HEADER.exec(line);
		if (header) messages.push({ author: header[1].trim(), text: header[2] });
		else if (messages.length && messages[messages.length - 1].author !== null)
			messages[messages.length - 1].text += `\n${line}`;
		else messages.push({ author: null, text: line });
	}
	const contact = contactName ? normalizeName(contactName) : "";
	const fromContact = contact ? messages.filter((m) => m.author && normalizeName(m.author) === contact) : [];
	return (fromContact.length ? fromContact : messages).map((m) => m.text.trim()).filter(Boolean);
}

/**
 * Sugere a situação do aceite a partir da resposta colada pelo vendedor (ele confirma na tela).
 * Olha a sequência inteira de mensagens seguidas do contato, não só a primeira linha
 * ("Oi" / "Quem fala?" / "Pode mandar sim"). Número errado e pedido para sair têm prioridade.
 * Ideia do ZapFlow OS (https://github.com/matheusmongarde/zapflow): responder a sequência toda de uma vez.
 */
export function classifyReply(
	text: string,
	contactName?: string | null,
): "OPTED_IN" | "OPTED_OUT" | "WRONG_NUMBER" | null {
	const messages = replyMessages(text, contactName);
	if (!messages.length) return null;
	if (messages.some((m) => WRONG.test(m))) return "WRONG_NUMBER";
	if (messages.some((m) => OPT_OUT.test(m))) return "OPTED_OUT";
	if (messages.some((m) => m.split("\n").some((line) => OPT_IN.test(line.trim())))) return "OPTED_IN";
	return null;
}
