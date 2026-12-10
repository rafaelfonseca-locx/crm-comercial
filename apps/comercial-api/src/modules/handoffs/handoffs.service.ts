import { notFound } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { type HandoffPromise, toDay } from "./handoffs.schema.js";

/** Grava (ou atualiza) o que o comercial prometeu. Usado no ganho e na edição posterior. */
export async function savePromise(dealId: number, input: HandoffPromise, userId: string) {
	const deal = await prisma.deal.findUnique({
		where: { id: dealId },
		select: { id: true, service: { select: { marginPercent: true } } },
	});
	if (!deal) throw notFound("Negócio");
	const data = {
		scope: input.scope,
		promisedAt: toDay(input.promisedAt) as Date,
		successFeeEstimate: input.successFeeEstimate ?? 0,
		specialConditions: input.specialConditions ?? null,
		deliveryOwner: input.deliveryOwner,
		marginPlanned:
			input.marginPlanned ?? (deal.service.marginPercent !== null ? Number(deal.service.marginPercent) : null),
	};
	return prisma.handoff.upsert({
		where: { dealId },
		create: { dealId, ...data, createdById: userId },
		update: data,
	});
}
