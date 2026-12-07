/**
 * Regras da fila do OpenBot que não dependem do banco: divisão dos contatos entre os números de envio,
 * leitura das colunas que os agentes preenchem e o resumo por número.
 */

export const PHONE_STATES = [
	"pendente",
	"sem_whatsapp",
	"nao_entregue",
	"pessoa_errada",
	"entregue",
	"validado",
	"encerrado",
] as const;
export type PhoneState = (typeof PHONE_STATES)[number];

export type QueuePhoneState = {
	current: 1 | 2 | 3 | null;
	phones: [PhoneState | null, PhoneState | null, PhoneState | null];
};

/**
 * Divide os contatos sem número entre os números de envio, sempre para o que tem menos contatos,
 * na ordem da lista. Quem já tem número continua nele (o contato nunca troca de número).
 */
export function assignSenders(ids: number[], senders: string[], current: Record<string, number>) {
	const load = new Map(senders.map((s) => [s, current[s] ?? 0]));
	const result = new Map<number, string>();
	if (!senders.length) return result;
	for (const id of ids) {
		let best = senders[0];
		for (const s of senders) if ((load.get(s) ?? 0) < (load.get(best) ?? 0)) best = s;
		result.set(id, best);
		load.set(best, (load.get(best) ?? 0) + 1);
	}
	return result;
}

const norm = (v: string | undefined) => (v ?? "").trim().toLowerCase().replace(/\s+/g, "_");

/** Situação dos três telefones e o telefone da vez, como o agente devolve na fila. */
export function phoneStateFromRow(row: Record<string, string | undefined>): QueuePhoneState | null {
	const phones = [1, 2, 3].map((n) => {
		const v = norm(row[`situacao_tel_${n}`]);
		return (PHONE_STATES as readonly string[]).includes(v) ? (v as PhoneState) : null;
	}) as QueuePhoneState["phones"];
	const turn = Number(norm(row.telefone_da_vez).replace(/\D/g, ""));
	const current = turn === 1 || turn === 2 || turn === 3 ? turn : null;
	if (!current && phones.every((p) => !p)) return null;
	return { current, phones };
}

/** Data da fila (ISO ou dd/mm/aaaa hh:mm). Inválida ou vazia: null. */
export function parseQueueDate(value: string | undefined): Date | null {
	const v = value?.trim();
	if (!v) return null;
	const br = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2}))?/);
	const date = br
		? new Date(Number(br[3]), Number(br[2]) - 1, Number(br[1]), Number(br[4] ?? 0), Number(br[5] ?? 0))
		: new Date(v);
	return Number.isNaN(date.getTime()) ? null : date;
}

export type SenderRow = {
	sender: string | null;
	sentAt: Date | null;
	consent: string | null;
	lastOutcome: string | null;
};

export type SenderSummary = {
	sender: string;
	contacts: number;
	sent: number;
	sentToday: number;
	optedIn: number;
	optedOut: number;
	wrong: number;
	replied: number;
};

/** Resumo por número de envio: contatos presos, enviados (total e hoje), aceites, recusas e pessoa errada. */
export function summarizeSenders(rows: SenderRow[], senders: string[], today: Date): SenderSummary[] {
	const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
	const map = new Map<string, SenderSummary>();
	const get = (s: string) => {
		let row = map.get(s);
		if (!row) {
			row = { sender: s, contacts: 0, sent: 0, sentToday: 0, optedIn: 0, optedOut: 0, wrong: 0, replied: 0 };
			map.set(s, row);
		}
		return row;
	};
	for (const s of senders) get(s);
	for (const r of rows) {
		if (!r.sender) continue;
		const row = get(r.sender);
		row.contacts++;
		if (r.sentAt) {
			row.sent++;
			if (r.sentAt >= start) row.sentToday++;
		}
		if (r.consent === "OPTED_IN") row.optedIn++;
		if (r.consent === "OPTED_OUT") row.optedOut++;
		if (r.consent === "WRONG_NUMBER") row.wrong++;
		if (r.lastOutcome === "CALL_BACK" || r.lastOutcome === "NOT_INTERESTED") row.replied++;
	}
	return [...map.values()];
}
