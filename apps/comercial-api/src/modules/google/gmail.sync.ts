import { prisma } from "../../lib/prisma.js";
import { parseGmailMessage } from "./gmail.parse.js";
import {
	GMAIL_SCOPE,
	getGmailMessageMeta,
	hasScope,
	isGoogleConfigured,
	listGmailMessageIds,
} from "./google.service.js";

/**
 * E-mails com clientes no histórico: para cada executivo que ligou o Gmail, lê os cabeçalhos das mensagens novas
 * e grava no negócio as que foram trocadas com um contato cadastrado (assunto e prévia curta, nunca o corpo
 * nem anexos). Vai para o negócio aberto mais recente da empresa do contato (de preferência o dele).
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
	const ids = await listGmailMessageIds(userId, new Date(since.getTime() - 10 * 60 * 1000));
	let saved = 0;
	for (const id of ids) {
		if (await prisma.activity.findUnique({ where: { gmailMessageId: id }, select: { id: true } })) continue;
		const meta = await getGmailMessageMeta(userId, id);
		if (!meta) continue;
		const mail = parseGmailMessage(meta, email);
		if (!mail.counterparts.length) continue;
		const contact = await prisma.contact.findFirst({
			where: { email: { in: mail.counterparts, mode: "insensitive" } },
			select: { id: true, companyId: true },
		});
		if (!contact) continue;
		const deal =
			(await prisma.deal.findFirst({
				where: { contactId: contact.id, status: { in: ["OPEN", "STAND_BY"] } },
				orderBy: { updatedAt: "desc" },
				select: { id: true },
			})) ??
			(await prisma.deal.findFirst({
				where: { companyId: contact.companyId, status: { in: ["OPEN", "STAND_BY"] } },
				orderBy: { updatedAt: "desc" },
				select: { id: true },
			})) ??
			(await prisma.deal.findFirst({
				where: { companyId: contact.companyId },
				orderBy: { updatedAt: "desc" },
				select: { id: true },
			}));
		if (!deal) continue;
		await prisma.$transaction([
			prisma.activity.create({
				data: {
					dealId: deal.id,
					type: "EMAIL",
					title: `${mail.direction === "sent" ? "E-mail enviado" : "E-mail recebido"}: ${mail.subject}`,
					body: mail.snippet || null,
					completedAt: mail.sentAt,
					authorId: mail.direction === "sent" ? userId : null,
					gmailMessageId: mail.id,
				},
			}),
			...(mail.direction === "sent"
				? [
						prisma.deal.updateMany({
							where: { id: deal.id, OR: [{ lastContactAt: null }, { lastContactAt: { lt: mail.sentAt } }] },
							data: { lastContactAt: mail.sentAt },
						}),
					]
				: []),
		]);
		saved++;
	}
	await prisma.setting.upsert({
		where: { key: markerKey(userId) },
		create: { key: markerKey(userId), value: startedAt.toISOString() },
		update: { value: startedAt.toISOString() },
	});
	return saved;
}

/** Tarefa agendada: todos os executivos com o Gmail ligado. Falha de um não para os outros. */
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
