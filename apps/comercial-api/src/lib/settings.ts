import { prisma } from "./prisma.js";

/** Configurações gerais do CRM (tabela Setting, valor em JSON). */
export type AppSettings = {
	/** E-mails do jurídico que recebem o pedido de minuta. Vazio = usuários com papel Jurídico. */
	legalEmails: string[];
	/** Dias sem mudança para o contrato ficar em atenção (amarelo) e atrasado (vermelho). */
	contractAttentionDays: number;
	contractLateDays: number;
	/** Dias depois do envio sem resposta do cliente para avisar o executivo. */
	proposalNoResponseDays: number;
	/** Relatório semanal por e-mail na segunda às 00h01. */
	weeklyReportEnabled: boolean;
	/** Campo personalizado do RD Station que recebe a situação do negócio (crie no RD com este nome). */
	rdStatusField: string;
	/** Envia ao RD Station cada mudança de situação (quando o app estiver conectado). */
	rdSyncEnabled: boolean;
	/** Página usada no link da mensagem de WhatsApp (recebe os UTMs). */
	outreachBaseUrl: string;
};

export const DEFAULT_SETTINGS: AppSettings = {
	legalEmails: [],
	contractAttentionDays: 5,
	contractLateDays: 10,
	proposalNoResponseDays: 7,
	weeklyReportEnabled: true,
	rdStatusField: "cf_situacao_crm_comercial",
	rdSyncEnabled: true,
	outreachBaseUrl: "https://www.locx.com.br",
};

const KEY = "app";

export async function getSettings(): Promise<AppSettings> {
	const row = await prisma.setting.findUnique({ where: { key: KEY } });
	return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<AppSettings>) ?? {}) };
}

export async function saveSettings(patch: Partial<AppSettings>) {
	const next = { ...(await getSettings()), ...patch };
	await prisma.setting.upsert({ where: { key: KEY }, create: { key: KEY, value: next }, update: { value: next } });
	return next;
}

/** Valor livre guardado na tabela Setting (marcadores de tarefas agendadas, por exemplo). */
export async function getMarker(key: string) {
	const row = await prisma.setting.findUnique({ where: { key } });
	return (row?.value as string | null) ?? null;
}

export async function setMarker(key: string, value: string) {
	await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}
