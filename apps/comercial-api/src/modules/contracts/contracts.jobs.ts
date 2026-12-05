import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";
import { getSettings } from "../../lib/settings.js";
import { localWeekKey } from "../../lib/time.js";
import { notify } from "../notifications/notifications.service.js";
import { CLOSED_CONTRACT_STAGES, CONTRACT_STAGE_LABELS, daysIn } from "./contracts.rules.js";

const DAY = 24 * 60 * 60 * 1000;
const CONTACT_TYPES = ["CALL", "EMAIL", "WHATSAPP", "MEETING", "FOLLOW_UP"] as const;

/** Contrato parado na mesma etapa além do limite de atenção (T20). Avisa executivo e jurídico, uma vez por semana. */
export async function notifyStalledContracts(now = new Date()) {
	const settings = await getSettings();
	const limit = new Date(now.getTime() - settings.contractAttentionDays * DAY);
	const contracts = await prisma.contract.findMany({
		where: { stage: { notIn: CLOSED_CONTRACT_STAGES }, stageChangedAt: { lt: limit } },
		select: {
			id: true,
			stage: true,
			stageChangedAt: true,
			ownerId: true,
			legalId: true,
			dealId: true,
			company: { select: { name: true } },
		},
	});
	const week = localWeekKey(now, env.APP_TIMEZONE);
	for (const contract of contracts) {
		const days = daysIn(contract.stageChangedAt, now);
		await notify([contract.ownerId, contract.legalId], {
			type: "CONTRACT_STALLED",
			title: `Contrato parado há ${days} dias: ${contract.company.name}`,
			body: CONTRACT_STAGE_LABELS[contract.stage],
			dealId: contract.dealId,
			link: `/contratos?id=${contract.id}`,
			dedupeKey: `contract-stalled:${contract.id}:${contract.stage}:${week}`,
		});
	}
}

/** Proposta enviada há X dias sem nenhum contato registrado depois do envio (T20). Um aviso por proposta. */
export async function notifyProposalsWithoutResponse(now = new Date()) {
	const settings = await getSettings();
	const limit = new Date(now.getTime() - settings.proposalNoResponseDays * DAY);
	const proposals = await prisma.proposal.findMany({
		where: { status: "SENT", sentAt: { lt: limit, gte: new Date(now.getTime() - 60 * DAY) }, deal: { status: "OPEN" } },
		select: {
			id: true,
			version: true,
			sentAt: true,
			deal: {
				select: {
					id: true,
					ownerId: true,
					company: { select: { name: true } },
					service: { select: { name: true } },
				},
			},
		},
	});
	for (const proposal of proposals) {
		if (!proposal.sentAt) continue;
		const answered = await prisma.activity.count({
			where: { dealId: proposal.deal.id, type: { in: [...CONTACT_TYPES] }, completedAt: { gt: proposal.sentAt } },
		});
		if (answered) continue;
		await notify([proposal.deal.ownerId], {
			type: "PROPOSAL_NO_RESPONSE",
			title: `Proposta sem resposta há ${daysIn(proposal.sentAt, now)} dias: ${proposal.deal.company.name}`,
			body: `${proposal.deal.service.name} · proposta v${proposal.version}`,
			dealId: proposal.deal.id,
			dedupeKey: `proposal-no-response:${proposal.id}`,
		});
	}
}
