import { webUrl } from "../../config/env.js";
import { renderEmail, sendEmail } from "../../lib/mailer.js";
import { prisma } from "../../lib/prisma.js";

export type NotificationType =
	| "DEAL_ASSIGNED"
	| "TASK_ASSIGNED"
	| "TASK_OVERDUE"
	| "FOLLOW_UP_DUE"
	| "MEETING_SOON"
	| "PROPOSAL_EXPIRING"
	| "DEAL_IDLE"
	| "CALENDAR"
	| "TRANSCRIPT"
	| "DRAFT_REQUESTED"
	| "CONTRACT_STAGE"
	| "CONTRACT_SIGNED"
	| "CONTRACT_STALLED"
	| "PROPOSAL_NO_RESPONSE"
	| "WEEKLY_REPORT"
	| "BIRTHDAY"
	| "PARTNERSHIP_ANNIVERSARY"
	| "PORTFOLIO_NEXT_STEP"
	| "PROSPECT_HANDOFF"
	| "INBOUND_LEAD"
	| "CADENCE_FINISHED"
	| "TRIAL_ENDING"
	| "COMMISSION_CREATED"
	| "DEAL_STALLED"
	| "NO_NEXT_STEP"
	| "HANDOFF_MISSING";

/** Tipos que também vão por e-mail (se a pessoa quiser e o SMTP estiver configurado). */
const EMAIL_TYPES: NotificationType[] = ["DEAL_ASSIGNED", "TASK_ASSIGNED", "DRAFT_REQUESTED", "CONTRACT_SIGNED"];

type NotifyInput = {
	type: NotificationType;
	title: string;
	body?: string | null;
	dealId?: number | null;
	/** Caminho na tela, quando não é um negócio (ex.: /contratos?id=3) */
	link?: string | null;
	/** Mesma chave para o mesmo usuário não gera aviso repetido */
	dedupeKey?: string;
	/** Quem causou o evento não é avisado */
	actorId?: string | null;
};

export const dealUrl = (dealId: number) => webUrl(`/negocios/${dealId}`);

export async function notify(userIds: (string | null | undefined)[], input: NotifyInput) {
	const recipients = [...new Set(userIds.filter((id): id is string => !!id && id !== input.actorId))];
	if (recipients.length === 0) return;
	const users = await prisma.user.findMany({
		where: { id: { in: recipients }, active: true },
		select: { id: true, email: true, emailOnAssigned: true },
	});
	for (const user of users) {
		const dedupeKey = input.dedupeKey ? `${input.dedupeKey}:${user.id}` : null;
		if (dedupeKey && (await prisma.notification.findUnique({ where: { dedupeKey }, select: { id: true } }))) continue;
		const notification = await prisma.notification.create({
			data: {
				userId: user.id,
				type: input.type,
				title: input.title,
				body: input.body ?? null,
				dealId: input.dealId ?? null,
				link: input.link ?? (input.dealId ? `/negocios/${input.dealId}` : null),
				dedupeKey,
			},
		});
		if (EMAIL_TYPES.includes(input.type) && user.emailOnAssigned) {
			const sent = await sendEmail(
				user.email,
				input.title,
				renderEmail({
					title: input.title,
					paragraphs: input.body ? [input.body] : [],
					cta: input.dealId ? { label: "Abrir no CRM", href: dealUrl(input.dealId) } : undefined,
				}),
			);
			if (sent) await prisma.notification.update({ where: { id: notification.id }, data: { emailedAt: new Date() } });
		}
	}
}

/** Não deixa um aviso derrubar a ação principal. */
export function notifySafely(userIds: (string | null | undefined)[], input: NotifyInput) {
	notify(userIds, input).catch((error) => console.error("Falha ao criar notificação:", error));
}
