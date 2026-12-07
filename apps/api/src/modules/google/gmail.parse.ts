/**
 * Leitura dos cabeçalhos do Gmail para o histórico: quem mandou, para quem, assunto e direção.
 * Só cabeçalhos e a prévia curta do Gmail entram no CRM, nunca o corpo inteiro nem anexos.
 */

export type GmailHeaders = { name: string; value: string }[];

/** "Ana <ana@x.com>, b@y.com" → ["ana@x.com", "b@y.com"] */
export function parseAddresses(value: string | null | undefined) {
	if (!value) return [];
	const found = value.match(/[A-Z0-9._%+'-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? [];
	return [...new Set(found.map((e) => e.toLowerCase()))];
}

const header = (headers: GmailHeaders | undefined, name: string) =>
	headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? null;

export type ParsedEmail = {
	id: string;
	threadId: string;
	subject: string;
	snippet: string;
	sentAt: Date;
	direction: "sent" | "received";
	/** Endereços do outro lado da conversa (sem o próprio vendedor) */
	counterparts: string[];
};

/** Interpreta a mensagem do ponto de vista do dono da caixa (`ownEmail`). */
export function parseGmailMessage(
	message: {
		id: string;
		threadId: string;
		snippet?: string;
		internalDate?: string;
		labelIds?: string[];
		payload?: { headers?: GmailHeaders };
	},
	ownEmail: string,
): ParsedEmail {
	const headers = message.payload?.headers;
	const own = ownEmail.toLowerCase();
	const from = parseAddresses(header(headers, "From"));
	const to = [...parseAddresses(header(headers, "To")), ...parseAddresses(header(headers, "Cc"))];
	const sent = (message.labelIds ?? []).includes("SENT") || from.includes(own);
	const counterparts = (sent ? to : from).filter((e) => e !== own);
	const internal = Number(message.internalDate);
	const date = Number.isFinite(internal) && internal > 0 ? new Date(internal) : new Date(header(headers, "Date") ?? "");
	return {
		id: message.id,
		threadId: message.threadId,
		subject: (header(headers, "Subject") ?? "(sem assunto)").slice(0, 200),
		snippet: decodeEntities(message.snippet ?? "").slice(0, 500),
		sentAt: Number.isNaN(date.getTime()) ? new Date() : date,
		direction: sent ? "sent" : "received",
		counterparts: [...new Set(counterparts)],
	};
}

function decodeEntities(text: string) {
	return text
		.replace(/&#39;/g, "'")
		.replace(/&quot;/g, '"')
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&amp;/g, "&");
}
