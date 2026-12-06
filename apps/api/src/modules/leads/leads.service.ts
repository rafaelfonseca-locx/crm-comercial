import type { LeadStage, LeadStatus, Prisma } from "@prisma/client";
import { HttpError, notFound } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { syncLeadToRdSafely } from "../integrations/rdstation.api.js";
import { buildPostSaleTasks, pendingPostSaleTasks } from "../postsale/postsale.js";
import { endCadence } from "./cadence.js";
import { calculateReferral } from "./partner-agreement.js";
import { missingForStage } from "./stage-gates.js";

export const STAGE_LABELS: Record<LeadStage, string> = {
	NEW: "Novo lead",
	QUALIFICATION: "Pré-atendimento",
	MEETING: "Reunião",
	TRIAL: "Trial",
	CLOSING: "Venda",
};

type Tx = Prisma.TransactionClient;

/** Tarefa "Retomar contato" criada ao mover para nutrição. */
const NURTURE_TASK = { path: ["kind"], equals: "NURTURE_RESUME" } satisfies Prisma.JsonFilter<"Activity">;

/** Ao sair da nutrição, a tarefa de retomada pendente perde o sentido. */
async function clearNurtureTask(tx: Tx, leadId: number) {
	await tx.activity.deleteMany({ where: { leadId, type: "TASK", completedAt: null, metadata: NURTURE_TASK } });
}

async function getLeadOrFail(tx: Tx, id: number) {
	const lead = await tx.lead.findUnique({ where: { id } });
	if (!lead) throw notFound("Lead");
	return lead;
}

/** Campos do pós-venda zerados quando o lead deixa de ser cliente (reaberto ou perdido). */
const clearedPostSale = {
	health: null,
	healthUpdatedAt: null,
	churnReason: null,
	churnDetail: null,
	churnedAt: null,
} satisfies Prisma.LeadUpdateInput;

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

/** Primeiro contato do time com o lead (só grava o primeiro). */
export async function markFirstContact(tx: Tx, leadId: number, at = new Date()) {
	await tx.lead.updateMany({ where: { id: leadId, firstContactAt: null }, data: { firstContactAt: at } });
}

/** Confere as travas da etapa; `force` (só gestores) passa por cima. */
async function assertStageGate(tx: Tx, lead: Awaited<ReturnType<typeof getLeadOrFail>>, stage: LeadStage) {
	const [meetings, trial, sentProposals] = await Promise.all([
		tx.activity.count({ where: { leadId: lead.id, type: "MEETING" } }),
		tx.trial.findUnique({ where: { leadId: lead.id }, select: { id: true } }),
		tx.proposal.count({ where: { leadId: lead.id, status: { in: ["SENT", "ACCEPTED"] } } }),
	]);
	const missing = missingForStage(lead.stage, stage, {
		firstContactAt: lead.firstContactAt,
		meetings,
		hasTrial: Boolean(trial),
		plan: lead.plan,
		estimatedValue: lead.estimatedValue === null ? null : Number(lead.estimatedValue),
		sentProposals,
	});
	if (missing.length > 0) {
		throw new HttpError(422, `Para mover para ${STAGE_LABELS[stage]}: ${missing.join("; ")}.`, {
			code: "STAGE_GATE",
			missing,
		});
	}
}

export async function moveStage(
	leadId: number,
	stage: LeadStage,
	userId: string | null,
	options: { enforceGates?: boolean } = {},
) {
	const result = await prisma.$transaction(async (tx) => {
		const lead = await getLeadOrFail(tx, leadId);
		if (lead.status !== "OPEN") throw new HttpError(400, "Reabra o lead antes de mudar a etapa");
		if (lead.stage === stage) return lead;
		if (options.enforceGates) await assertStageGate(tx, lead, stage);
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
		// Data de fechamento informada no diálogo (padrão: agora)
		wonAt?: Date | null;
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
		await endCadence(tx, leadId, userId, "Cadência encerrada: venda ganha");
		await clearNurtureTask(tx, leadId);
		const wonAt = data.wonAt ?? new Date();
		// Cliente entra no pós-venda com o roteiro de acompanhamento (clientes, não parceiros)
		if (lead.kind === "PROSPECT") {
			await tx.activity.createMany({ data: buildPostSaleTasks(leadId, wonAt, lead.ownerId ?? userId, userId) });
		}
		return tx.lead.update({
			where: { id: leadId },
			data: {
				status: "WON",
				stage: "CLOSING",
				wonAt,
				...clearedPostSale,
				...(lead.kind === "PROSPECT" ? { health: "HEALTHY" as const, healthUpdatedAt: new Date() } : {}),
				lostAt: null,
				lostReason: null,
				lostDetail: null,
				resumeAt: null,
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

export async function markAsLost(
	leadId: number,
	data: { reason: string; detail: string; note?: string | null },
	userId: string,
) {
	const result = await prisma.$transaction(async (tx) => {
		const lead = await getLeadOrFail(tx, leadId);
		if (lead.status === "LOST") throw new HttpError(400, "Este lead já está marcado como perdido");
		await recordTransition(
			tx,
			lead,
			{ stage: lead.stage, status: "LOST" },
			userId,
			`Marcado como perdido: ${data.reason} (${data.detail})`,
		);
		if (data.note) {
			await tx.activity.create({ data: { leadId, type: "NOTE", body: data.note, authorId: userId } });
		}
		await tx.trial.updateMany({ where: { leadId, status: "ACTIVE" }, data: { status: "CANCELED" } });
		await endCadence(tx, leadId, userId, "Cadência encerrada: lead perdido");
		await clearNurtureTask(tx, leadId);
		await tx.activity.deleteMany({ where: pendingPostSaleTasks(leadId) });
		return tx.lead.update({
			where: { id: leadId },
			data: {
				status: "LOST",
				lostAt: new Date(),
				wonAt: null,
				lostReason: data.reason,
				lostDetail: data.detail,
				resumeAt: null,
				...clearedPostSale,
			},
		});
	});
	syncLeadToRdSafely(leadId);
	return result;
}

export async function reopen(leadId: number, userId: string) {
	const result = await prisma.$transaction(async (tx) => {
		const lead = await getLeadOrFail(tx, leadId);
		if (lead.status === "OPEN") throw new HttpError(400, "Este lead já está em aberto");
		await recordTransition(
			tx,
			lead,
			{ stage: lead.stage, status: "OPEN" },
			userId,
			lead.status === "NURTURING" ? "Saiu da nutrição e voltou ao pipeline" : "Lead reaberto",
		);
		await clearNurtureTask(tx, leadId);
		await tx.activity.deleteMany({ where: pendingPostSaleTasks(leadId) });
		return tx.lead.update({
			where: { id: leadId },
			data: {
				status: "OPEN",
				wonAt: null,
				lostAt: null,
				lostReason: null,
				lostDetail: null,
				resumeAt: null,
				stageChangedAt: new Date(),
				...clearedPostSale,
			},
		});
	});
	syncLeadToRdSafely(leadId);
	return result;
}

/** Em nutrição: sai do pipeline ativo sem contar como perda e agenda a retomada do contato. */
export async function markAsNurturing(leadId: number, data: { resumeAt: Date; note?: string | null }, userId: string) {
	const result = await prisma.$transaction(async (tx) => {
		const lead = await getLeadOrFail(tx, leadId);
		if (lead.status === "NURTURING") throw new HttpError(400, "Este lead já está em nutrição");
		if (lead.status === "WON") throw new HttpError(400, "Lead ganho não vai para nutrição");
		const resumeLabel = data.resumeAt.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
		await recordTransition(
			tx,
			lead,
			{ stage: lead.stage, status: "NURTURING" },
			userId,
			`Movido para nutrição (retomar em ${resumeLabel})`,
		);
		if (data.note) {
			await tx.activity.create({ data: { leadId, type: "NOTE", body: data.note, authorId: userId } });
		}
		await tx.trial.updateMany({ where: { leadId, status: "ACTIVE" }, data: { status: "CANCELED" } });
		await endCadence(tx, leadId, userId, "Cadência encerrada: lead em nutrição");
		await clearNurtureTask(tx, leadId);
		await tx.activity.create({
			data: {
				leadId,
				type: "TASK",
				title: "Retomar contato (lead em nutrição)",
				dueAt: data.resumeAt,
				authorId: userId,
				assigneeId: lead.ownerId ?? userId,
				metadata: { kind: "NURTURE_RESUME" },
			},
		});
		return tx.lead.update({
			where: { id: leadId },
			data: {
				status: "NURTURING",
				resumeAt: data.resumeAt,
				wonAt: null,
				lostAt: null,
				lostReason: null,
				lostDetail: null,
				stageChangedAt: new Date(),
			},
		});
	});
	syncLeadToRdSafely(leadId);
	return result;
}

/** Corrige a data de fechamento de uma venda já ganha (gestores). */
export async function setWonDate(leadId: number, wonAt: Date, userId: string) {
	return prisma.$transaction(async (tx) => {
		const lead = await getLeadOrFail(tx, leadId);
		if (lead.status !== "WON") throw new HttpError(400, "Só vendas ganhas têm data de fechamento");
		const label = (d: Date) => d.toLocaleDateString("pt-BR");
		await tx.activity.create({
			data: {
				leadId,
				type: "SYSTEM",
				title: "Alterou Data de fechamento",
				body: `Data de fechamento: ${lead.wonAt ? label(lead.wonAt) : "vazio"} → ${label(wonAt)}`,
				authorId: userId,
				metadata: { changes: [{ field: "wonAt", from: lead.wonAt?.toISOString() ?? null, to: wonAt.toISOString() }] },
			},
		});
		return tx.lead.update({ where: { id: leadId }, data: { wonAt } });
	});
}
