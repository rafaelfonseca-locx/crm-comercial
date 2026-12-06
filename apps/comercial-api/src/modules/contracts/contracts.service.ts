import type { AuthUser } from "../../lib/auth.js";
import type { ContractStage, Prisma } from "../../lib/db.js";
import { HttpError, notFound } from "../../lib/http.js";
import { renderEmail, sendEmail } from "../../lib/mailer.js";
import { prisma } from "../../lib/prisma.js";
import { getSettings } from "../../lib/settings.js";
import { changeStatus } from "../deals/deals.service.js";
import { missingFor } from "../deals/stage-rules.js";
import { dealUrl, notifySafely } from "../notifications/notifications.service.js";
import { CONTRACT_STAGE_LABELS, contractFarol, daysIn, draftSubject, formatCnpj } from "./contracts.rules.js";

const userSelect = { id: true, name: true, color: true } as const;

export const contractInclude = {
	company: { select: { id: true, name: true, cnpj: true, segment: true } },
	deal: {
		select: {
			id: true,
			stage: true,
			status: true,
			amount: true,
			service: { select: { id: true, name: true, line: true } },
		},
	},
	owner: { select: userSelect },
	legal: { select: userSelect },
	documents: {
		select: { id: true, kind: true, fileName: true, mimeType: true, size: true, createdAt: true },
		orderBy: { createdAt: "desc" },
	},
} satisfies Prisma.ContractInclude;

type ContractRow = Prisma.ContractGetPayload<{ include: typeof contractInclude }>;

export async function withFarol<T extends ContractRow>(rows: T[]) {
	const settings = await getSettings();
	const limits = { attentionDays: settings.contractAttentionDays, lateDays: settings.contractLateDays };
	const now = new Date();
	return rows.map((c) => ({
		...c,
		deal: c.deal ? { ...c.deal, amount: Number(c.deal.amount) } : null,
		daysInStage: daysIn(c.stageChangedAt, now),
		farol: contractFarol(c, limits, now),
	}));
}

/** Pessoas do jurídico: e-mails configurados ou, se vazio, usuários com papel Jurídico. */
async function legalRecipients() {
	const settings = await getSettings();
	const legalUsers = await prisma.user.findMany({
		where: { role: "LEGAL", active: true },
		select: { id: true, email: true },
	});
	const emails = settings.legalEmails.length ? settings.legalEmails : legalUsers.map((u) => u.email);
	return { emails, userIds: legalUsers.map((u) => u.id) };
}

/** O que falta para pedir a minuta: CNPJ, proposta anexada e contrato social da empresa. */
export async function draftRequirements(dealId: number) {
	const deal = await prisma.deal.findUnique({
		where: { id: dealId },
		select: {
			id: true,
			companyId: true,
			company: { select: { cnpj: true } },
			proposals: { select: { id: true }, orderBy: { version: "desc" }, take: 1 },
		},
	});
	if (!deal) throw notFound("Negócio");
	const socialContract = await prisma.document.findFirst({
		where: { companyId: deal.companyId, kind: "SOCIAL_CONTRACT" },
		select: { id: true },
	});
	const missing: string[] = [];
	if (!deal.company.cnpj) missing.push("CNPJ da empresa");
	if (!deal.proposals.length) missing.push("Arquivo da proposta");
	if (!socialContract) missing.push("Contrato social da empresa");
	return missing;
}

/**
 * Botão "Pedir minuta" (T18): envia ao jurídico a última proposta, o CNPJ e o contrato social,
 * com assunto padronizado, e abre o contrato na esteira em Revisão inicial.
 */
export async function requestDraft(dealId: number, note: string | null, user: AuthUser) {
	const missing = await draftRequirements(dealId);
	if (missing.length) throw new HttpError(422, `Para pedir a minuta, falta: ${missing.join(", ")}`, { missing });
	const deal = await prisma.deal.findUniqueOrThrow({
		where: { id: dealId },
		include: {
			company: true,
			service: { select: { name: true } },
			owner: { select: { id: true, name: true, email: true } },
			contact: { select: { name: true, email: true, phone: true } },
			proposals: { orderBy: { version: "desc" }, take: 1 },
			contract: { select: { id: true } },
		},
	});
	const proposal = deal.proposals[0];
	const socialContract = await prisma.document.findFirstOrThrow({
		where: { companyId: deal.companyId, kind: "SOCIAL_CONTRACT" },
		orderBy: { createdAt: "desc" },
	});
	const { emails, userIds } = await legalRecipients();
	const subject = draftSubject({ company: deal.company.name, cnpj: deal.company.cnpj, service: deal.service.name });
	const requester = await prisma.user.findUnique({ where: { id: user.id }, select: { email: true, name: true } });
	const now = new Date();

	const contract = deal.contract
		? await prisma.contract.update({
				where: { id: deal.contract.id },
				data: {
					draftRequestedAt: now,
					events: { create: { toStage: "INITIAL_REVIEW", note: "Minuta pedida de novo ao jurídico", userId: user.id } },
				},
			})
		: await prisma.contract.create({
				data: {
					companyId: deal.companyId,
					dealId,
					ownerId: deal.ownerId ?? user.id,
					legalId: userIds[0] ?? null,
					solution: deal.service.name,
					draftRequestedAt: now,
					notes: note,
					events: { create: { toStage: "INITIAL_REVIEW", note: "Minuta pedida ao jurídico", userId: user.id } },
				},
			});

	const html = renderEmail({
		title: `Pedido de minuta: ${deal.company.name}`,
		paragraphs: [
			`${requester?.name ?? user.name} pediu a minuta do contrato de ${deal.service.name}. Seguem anexos a proposta aprovada (v${proposal.version}) e o contrato social.`,
			...(note ? [`Observações: ${note}`] : []),
		],
		items: [
			{
				label: "Empresa",
				detail: `${deal.company.name}${deal.company.legalName ? ` (${deal.company.legalName})` : ""}`,
			},
			{ label: "CNPJ", detail: formatCnpj(deal.company.cnpj ?? "") },
			{ label: "Serviço", detail: deal.service.name },
			{
				label: "Valor estimado",
				detail: Number(deal.amount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
			},
			...(proposal.conditions ? [{ label: "Condições negociadas", detail: proposal.conditions }] : []),
			{ label: "Parcelas", detail: String(proposal.installments) },
			...(deal.contact
				? [
						{
							label: "Contato do cliente",
							detail: [deal.contact.name, deal.contact.email, deal.contact.phone].filter(Boolean).join(" · "),
						},
					]
				: []),
			{ label: "Executivo", detail: deal.owner?.name ?? "-" },
		],
		cta: { label: "Abrir o negócio no CRM", href: dealUrl(dealId) },
	});
	const emailed = emails.length
		? await sendEmail(emails, subject, html, {
				replyTo: requester?.email,
				cc: deal.owner?.email && deal.owner.email !== requester?.email ? [deal.owner.email] : undefined,
				attachments: [
					{ filename: proposal.fileName, content: Buffer.from(proposal.data), contentType: proposal.mimeType },
					{
						filename: socialContract.fileName,
						content: Buffer.from(socialContract.data),
						contentType: socialContract.mimeType,
					},
				],
			})
		: false;

	await prisma.activity.create({
		data: {
			dealId,
			type: "SYSTEM",
			title: "Minuta pedida ao jurídico",
			body: emailed
				? `E-mail "${subject}" enviado para ${emails.join(", ")}`
				: "Aviso criado no CRM (e-mail não enviado: SMTP ou e-mail do jurídico não configurado)",
			authorId: user.id,
			completedAt: now,
		},
	});
	notifySafely(userIds, {
		type: "DRAFT_REQUESTED",
		title: `Minuta pedida: ${deal.company.name} · ${deal.service.name}`,
		body: note,
		dealId,
		actorId: user.id,
	});
	return { contractId: contract.id, emailed, recipients: emails, subject };
}

export type ContractPatch = {
	stage?: ContractStage;
	statusDetail?: string | null;
	platform?: string | null;
	documentType?: string;
	solution?: string | null;
	ownerId?: string | null;
	legalId?: string | null;
	notes?: string | null;
	registeredInLocxRe?: boolean;
	signedAt?: Date | null;
	note?: string | null;
};

export async function updateContract(id: number, patch: ContractPatch, user: AuthUser) {
	const current = await prisma.contract.findUnique({
		where: { id },
		include: {
			documents: { where: { kind: "SIGNED_CONTRACT" }, select: { id: true } },
			company: { select: { name: true } },
		},
	});
	if (!current) throw notFound("Contrato");
	const { stage, note, ...fields } = patch;
	const data: Prisma.ContractUncheckedUpdateInput = { ...fields };
	const now = new Date();
	if (patch.registeredInLocxRe !== undefined && patch.registeredInLocxRe !== current.registeredInLocxRe)
		data.registeredAt = patch.registeredInLocxRe ? now : null;
	const stageChanged = stage && stage !== current.stage;
	if (stageChanged) {
		if (stage === "SIGNED" && current.documents.length === 0)
			throw new HttpError(422, "Anexe o contrato assinado antes de marcar como assinado");
		data.stage = stage;
		data.stageChangedAt = now;
		if (stage === "SIGNED") data.signedAt = patch.signedAt ?? current.signedAt ?? now;
		data.events = { create: { fromStage: current.stage, toStage: stage, note: note ?? null, userId: user.id } };
	} else if (note) {
		data.events = { create: { fromStage: current.stage, toStage: current.stage, note, userId: user.id } };
	}
	const contract = await prisma.contract.update({ where: { id }, data });
	if (stageChanged && current.dealId) {
		await prisma.activity.create({
			data: {
				dealId: current.dealId,
				type: "SYSTEM",
				title: `Contrato: ${CONTRACT_STAGE_LABELS[current.stage]} → ${CONTRACT_STAGE_LABELS[stage]}`,
				body: note ?? null,
				authorId: user.id,
				completedAt: now,
			},
		});
		if (stage === "SIGNED") await winDealIfPossible(current.dealId, user);
	}
	if (stageChanged)
		notifySafely([current.ownerId, current.legalId], {
			type: stage === "SIGNED" ? "CONTRACT_SIGNED" : "CONTRACT_STAGE",
			title: `Contrato ${current.company.name}: ${CONTRACT_STAGE_LABELS[stage]}`,
			dealId: current.dealId,
			actorId: user.id,
		});
	return contract;
}

/** Contrato assinado marca o negócio como ganho, se ele ainda estiver em andamento e com os campos exigidos. */
async function winDealIfPossible(dealId: number, user: AuthUser) {
	const deal = await prisma.deal.findUnique({
		where: { id: dealId },
		include: { company: { select: { cnpj: true } }, contact: true, _count: { select: { proposals: true } } },
	});
	if (!deal || deal.status !== "OPEN") return;
	if (missingFor("WON", { ...deal, proposalCount: deal._count.proposals }).length) return;
	await changeStatus(dealId, { status: "WON", note: "Contrato assinado" }, user);
}
