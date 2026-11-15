import type { LeadStage, LeadStatus, Prisma } from "@prisma/client";
import { HttpError, notFound } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { syncLeadToRdSafely } from "../integrations/rdstation.api.js";
import { calculateReferral } from "./partner-agreement.js";

export const STAGE_LABELS: Record<LeadStage, string> = {
	NEW: "Novo lead",
	QUALIFICATION: "Pré-atendimento",
	MEETING: "Reunião",
	TRIAL: "Trial",
	CLOSING: "Venda",
};

type Tx = Prisma.TransactionClient;

async function getLeadOrFail(tx: Tx, id: number) {
	const lead = await tx.lead.findUnique({ where: { id } });
	if (!lead) throw notFound("Lead");
	return lead;
}

/**
 * Venda indicada por parceiro: desconto aplicado e remuneração pelo acordo do parceiro
 * (o diálogo de ganho pode ajustar os valores). Remuneração já paga não volta a pendente.
 */
async function referralOnWin(
	tx: Tx,
	lead: { referredById: number | null; estimatedValue: Prisma.Decimal | null; commissionStatus: string | null },
	data: { estimatedValue?: number | null; referralDiscount?: number | null; commissionAmount?: number | null },
) {
	if (!lead.referredById) return {};
	const partner = await tx.lead.findUnique({
		where: { id: lead.referredById },
		select: {
			agreementType: true,
			discountType: true,
			discountValue: true,
			commissionType: true,
			commissionValue: true,
			commissionMonths: true,
		},
	});
	if (!partner) return {};
	const monthly = data.estimatedValue ?? (lead.estimatedValue === null ? null : Number(lead.estimatedValue));
	const calculated = calculateReferral(
		{
			...partner,
			discountValue: partner.discountValue === null ? null : Number(partner.discountValue),
			commissionValue: partner.commissionValue === null ? null : Number(partner.commissionValue),
		},
		monthly,
	);
	if (lead.commissionStatus === "PAID") return {};
	return {
		referralDiscount: data.referralDiscount ?? calculated.referralDiscount,
		commissionAmount:
			calculated.commissionStatus === "PENDING" ? (data.commissionAmount ?? calculated.commissionAmount) : null,
		commissionStatus: calculated.commissionStatus,
		commissionPaidAt: null,
	};
}

async function recordTransition(
	tx: Tx,
	lead: { id: number; stage: LeadStage; status: LeadStatus },
	to: { stage: LeadStage; status: LeadStatus },
	userId: string | null,
	description: string,
) {
	await tx.stageEvent.create({
		data: {
			leadId: lead.id,
			fromStage: lead.stage,
			toStage: to.stage,
			fromStatus: lead.status,
			toStatus: to.status,
			userId,
		},
	});
	await tx.activity.create({
		data: {
			leadId: lead.id,
			type: "STAGE_CHANGE",
			title: description,
			authorId: userId,
			metadata: { fromStage: lead.stage, toStage: to.stage, fromStatus: lead.status, toStatus: to.status },
		},
	});
}

export async function moveStage(leadId: number, stage: LeadStage, userId: string | null) {
	const result = await prisma.$transaction(async (tx) => {
		const lead = await getLeadOrFail(tx, leadId);
		if (lead.status !== "OPEN") throw new HttpError(400, "Reabra o lead antes de mudar a etapa");
		if (lead.stage === stage) return lead;
		await recordTransition(
			tx,
			lead,
			{ stage, status: "OPEN" },
			userId,
			`Movido de ${STAGE_LABELS[lead.stage]} para ${STAGE_LABELS[stage]}`,
		);
		return tx.lead.update({ where: { id: leadId }, data: { stage, stageChangedAt: new Date() } });
	});
	syncLeadToRdSafely(leadId);
	return result;
}

export async function markAsWon(
	leadId: number,
	data: {
		estimatedValue?: number | null;
		plan?: string | null;
		billingCycle?: "MONTHLY" | "ANNUAL" | null;
		note?: string | null;
		referralDiscount?: number | null;
		commissionAmount?: number | null;
	},
	userId: string,
) {
	const result = await prisma.$transaction(async (tx) => {
		const lead = await getLeadOrFail(tx, leadId);
		if (lead.status === "WON") throw new HttpError(400, "Este lead já está marcado como ganho");
		const referral = await referralOnWin(tx, lead, data);
		await recordTransition(tx, lead, { stage: "CLOSING", status: "WON" }, userId, "Venda ganha 🎉");
		if (data.note) {
			await tx.activity.create({ data: { leadId, type: "NOTE", body: data.note, authorId: userId } });
		}
		await tx.trial.updateMany({ where: { leadId, status: "ACTIVE" }, data: { status: "CONVERTED" } });
		return tx.lead.update({
			where: { id: leadId },
			data: {
				status: "WON",
				stage: "CLOSING",
				wonAt: new Date(),
				lostAt: null,
				lostReason: null,
				stageChangedAt: new Date(),
				...(data.estimatedValue !== undefined && data.estimatedValue !== null
					? { estimatedValue: data.estimatedValue }
					: {}),
				...(data.plan ? { plan: data.plan } : {}),
				...(data.billingCycle ? { billingCycle: data.billingCycle } : {}),
				...referral,
			},
		});
	});
	syncLeadToRdSafely(leadId);
	return result;
}

export async function markAsLost(leadId: number, data: { reason: string; note?: string | null }, userId: string) {
	const result = await prisma.$transaction(async (tx) => {
		const lead = await getLeadOrFail(tx, leadId);
		if (lead.status === "LOST") throw new HttpError(400, "Este lead já está marcado como perdido");
		await recordTransition(
			tx,
			lead,
			{ stage: lead.stage, status: "LOST" },
			userId,
			`Marcado como perdido: ${data.reason}`,
		);
		if (data.note) {
			await tx.activity.create({ data: { leadId, type: "NOTE", body: data.note, authorId: userId } });
		}
		await tx.trial.updateMany({ where: { leadId, status: "ACTIVE" }, data: { status: "CANCELED" } });
		return tx.lead.update({
			where: { id: leadId },
			data: { status: "LOST", lostAt: new Date(), wonAt: null, lostReason: data.reason },
		});
	});
	syncLeadToRdSafely(leadId);
	return result;
}

export async function reopen(leadId: number, userId: string) {
	const result = await prisma.$transaction(async (tx) => {
		const lead = await getLeadOrFail(tx, leadId);
		if (lead.status === "OPEN") throw new HttpError(400, "Este lead já está em aberto");
		await recordTransition(tx, lead, { stage: lead.stage, status: "OPEN" }, userId, "Lead reaberto");
		return tx.lead.update({
			where: { id: leadId },
			data: { status: "OPEN", wonAt: null, lostAt: null, lostReason: null, stageChangedAt: new Date() },
		});
	});
	syncLeadToRdSafely(leadId);
	return result;
}
