import type { Prisma } from "@prisma/client";
import { cadenceProgress } from "./cadence.js";

export const userSummarySelect = {
	id: true,
	name: true,
	email: true,
	color: true,
	role: true,
	avatarUrl: true,
} satisfies Prisma.UserSelect;

/** Último encerramento (ganho ou perdido), para saber quem marcou e quando. */
function closingEvent() {
	return {
		where: { toStatus: { in: ["WON", "LOST"] } },
		orderBy: { createdAt: "desc" },
		take: 1,
		select: { createdAt: true, toStatus: true, user: { select: userSummarySelect } },
	} satisfies Prisma.Lead$stageEventsArgs;
}

// Parceiro que indicou, com o acordo (o diálogo de ganho mostra o desconto e calcula a remuneração)
const referrerSelect = {
	id: true,
	name: true,
	companyName: true,
	agreementType: true,
	discountType: true,
	discountValue: true,
	discountMonths: true,
	commissionType: true,
	commissionValue: true,
	commissionMonths: true,
} satisfies Prisma.LeadSelect;

const internalReferrerSelect = { id: true, name: true } satisfies Prisma.InternalReferrerSelect;
const campaignSelect = { id: true, name: true } satisfies Prisma.CampaignSelect;

export const leadListInclude = {
	owner: { select: userSummarySelect },
	referredBy: { select: referrerSelect },
	campaign: { select: campaignSelect },
	internalReferrer: { select: internalReferrerSelect },
	referralDefaultOwner: { select: userSummarySelect },
	participants: { include: { user: { select: userSummarySelect } }, orderBy: { createdAt: "asc" } },
	trial: { include: { checklist: { orderBy: { position: "asc" } } } },
	activities: {
		where: { type: { in: ["TASK", "MEETING"] }, completedAt: null },
		orderBy: { dueAt: "asc" },
		take: 1,
		select: { id: true, type: true, title: true, dueAt: true },
	},
	_count: { select: { activities: true } },
	stageEvents: closingEvent(),
} satisfies Prisma.LeadInclude;

export const leadDetailInclude = {
	owner: { select: userSummarySelect },
	referredBy: { select: referrerSelect },
	campaign: { select: campaignSelect },
	internalReferrer: { select: internalReferrerSelect },
	referralDefaultOwner: { select: userSummarySelect },
	participants: { include: { user: { select: userSummarySelect } }, orderBy: { createdAt: "asc" } },
	trial: {
		include: { checklist: { orderBy: { position: "asc" }, include: { doneBy: { select: userSummarySelect } } } },
	},
	stageEvents: closingEvent(),
	archivedBy: { select: userSummarySelect },
} satisfies Prisma.LeadInclude;

const toNumber = (value: Prisma.Decimal | null) => (value === null ? null : Number(value));

type LeadList = Prisma.LeadGetPayload<{ include: typeof leadListInclude }>;

/** Converte o lead para o formato da API, com a próxima atividade em destaque. */
export function serializeLead(lead: LeadList | Prisma.LeadGetPayload<{ include: typeof leadDetailInclude }>) {
	const { activities, stageEvents, ...rest } = lead as LeadList;
	const closing = lead.status === "OPEN" ? null : (stageEvents?.[0] ?? null);
	return {
		...rest,
		estimatedValue: lead.estimatedValue === null ? null : Number(lead.estimatedValue),
		nextActivity: activities?.[0] ?? null,
		// Quem fechou: o responsável pelo lead; sem responsável, quem marcou como ganho ou perdido
		closedBy: lead.status === "OPEN" ? null : (lead.owner ?? closing?.user ?? null),
		closedMarkedBy: closing?.user ?? null,
		referredBy: lead.referredBy
			? {
					...lead.referredBy,
					discountValue: toNumber(lead.referredBy.discountValue),
					commissionValue: toNumber(lead.referredBy.commissionValue),
				}
			: null,
		discountValue: toNumber(lead.discountValue),
		commissionValue: toNumber(lead.commissionValue),
		referralDiscount: toNumber(lead.referralDiscount),
		commissionAmount: toNumber(lead.commissionAmount),
		expectedCloseMonth: lead.expectedCloseMonth ? lead.expectedCloseMonth.toISOString().slice(0, 7) : null,
		cadence:
			lead.status === "OPEN" && lead.cadenceStartedAt
				? {
						...cadenceProgress({
							startedAt: lead.cadenceStartedAt,
							done: lead.cadenceStep,
							total: lead.cadenceDays.length,
						}),
						key: lead.cadenceKey,
					}
				: null,
	};
}
