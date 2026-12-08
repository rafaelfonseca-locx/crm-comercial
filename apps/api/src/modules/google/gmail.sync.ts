import { prisma } from "../../lib/prisma.js";
import { markFirstContact } from "../leads/leads.service.js";
import { parseGmailMessage } from "./gmail.parse.js";
import {
	GMAIL_SCOPE,
	getGmailMessageMeta,
	hasScope,
	isGoogleConfigured,
	listGmailMessageIds,
} from "./google.service.js";

/**
 * E-mails com leads no histórico: para cada vendedor que ligou o Gmail, lê os cabeçalhos das mensagens novas
 * e grava no lead as que foram trocadas com o e-mail dele (assunto e prévia curta, nunca o corpo nem anexos).
 * O id da mensagem fica em `externalId` ("gmail:<id>") para não duplicar.
 */
const markerKey = (userId: string) => `gmail:lastSync:${userId}`;
const FIRST_SYNC_DAYS = 3;

export async function syncGmailForUser(userId: string, email: string) {
	const marker = await prisma.setting.findUnique({ where: { key: markerKey(userId) } });
	const startedAt = new Date();
	const since =
		typeof marker?.value === "string"
			? new Date(marker.value)
			: new Date(startedAt.getTime() - FIRST_SYNC_DAYS * 24 * 60 * 60 * 1000);
	// Volta 10 min para não perder mensagens que chegaram durante a leitura anterior
	const ids = await listGmailMessageIds(userId, new Date(since.getTime() - 10 * 60 * 1000));
	let saved = 0;
	for (const id of ids) {
		if (await prisma.activity.findUnique({ where: { externalId: `gmail:${id}` }, select: { id: true } })) continue;
		const meta = await getGmailMessageMeta(userId, id);
		if (!meta) continue;
		const mail = parseGmailMessage(meta, email);
		if (!mail.counterparts.length) continue;
		const lead = await prisma.lead.findFirst({
			where: { email: { in: mail.counterparts, mode: "insensitive" } },
			orderBy: { updatedAt: "desc" },
			select: { id: true },
		});
		if (!lead) continue;
		await prisma.$transaction(async (tx) => {
			await tx.activity.create({
				data: {
					leadId: lead.id,
					type: "EMAIL",
					title: `${mail.direction === "sent" ? "E-mail enviado" : "E-mail recebido"}: ${mail.subject}`,
					body: mail.snippet || null,
					completedAt: mail.sentAt,
					authorId: mail.direction === "sent" ? userId : null,
					externalId: `gmail:${mail.id}`,
					metadata: { kind: "GMAIL", threadId: mail.threadId, direction: mail.direction },
				},
			});
			if (mail.direction === "sent") await markFirstContact(tx, lead.id, mail.sentAt);
		});
		saved++;
	}
	await prisma.setting.upsert({
		where: { key: markerKey(userId) },
		create: { key: markerKey(userId), value: startedAt.toISOString() },
		update: { value: startedAt.toISOString() },
	});
	return saved;
}

/** Tarefa agendada: todos os vendedores com o Gmail ligado. Falha de um não para os outros. */
export async function syncAllGmail() {
	if (!isGoogleConfigured()) return;
	const accounts = await prisma.googleAccount.findMany({ select: { userId: true, email: true, scope: true } });
	for (const account of accounts.filter((a) => hasScope(a.scope, GMAIL_SCOPE))) {
		try {
			await syncGmailForUser(account.userId, account.email);
		} catch (error) {
			console.error(`Falha ao ler o Gmail de ${account.email}:`, error instanceof Error ? error.message : error);
		}
	}
}
