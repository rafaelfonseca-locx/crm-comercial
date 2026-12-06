import express, { Router } from "express";
import { z } from "zod";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { isManager } from "../../middlewares/auth.js";
import type { Pricing } from "../catalog/pricing.js";
import { renderProposalHtml } from "./proposal-document.js";

export const proposalsRouter = Router();

const DAY = 24 * 60 * 60 * 1000;
/** Proposta válida por 30 dias a partir do envio (regra comum a todos os modelos). */
export const PROPOSAL_VALID_DAYS = 30;
/** FUP padrão depois do envio da proposta. */
export const FOLLOW_UP_AFTER_DAYS = 3;
const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = [
	"application/pdf",
	"application/msword",
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	"application/vnd.ms-powerpoint",
	"application/vnd.openxmlformats-officedocument.presentationml.presentation",
	"application/vnd.ms-excel",
	"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

const proposalSelect = {
	id: true,
	dealId: true,
	version: true,
	fileName: true,
	mimeType: true,
	size: true,
	status: true,
	sentAt: true,
	validUntil: true,
	amount: true,
	installments: true,
	conditions: true,
	createdAt: true,
	uploadedBy: { select: { id: true, name: true } },
} as const;

/** Envio do arquivo: corpo binário; nome do arquivo no cabeçalho x-file-name (codificado). */
proposalsRouter.post("/deals/:id/proposals", express.raw({ type: () => true, limit: MAX_BYTES }), async (req, res) => {
	const dealId = Number(req.params.id);
	const data = req.body;
	if (!Buffer.isBuffer(data) || data.length === 0) throw new HttpError(400, "Envie o arquivo da proposta");
	const mimeType = String(req.headers["content-type"] ?? "").split(";")[0];
	if (!ALLOWED_TYPES.includes(mimeType)) throw new HttpError(400, "Envie a proposta em PDF, Word, PowerPoint ou Excel");
	const fileName = decodeURIComponent(String(req.headers["x-file-name"] ?? "proposta")).slice(0, 200);
	const deal = await prisma.deal.findUnique({ where: { id: dealId }, select: { id: true, amount: true } });
	if (!deal) throw notFound("Negócio");
	const last = await prisma.proposal.findFirst({ where: { dealId }, orderBy: { version: "desc" } });
	const proposal = await prisma.proposal.create({
		data: {
			dealId,
			version: (last?.version ?? 0) + 1,
			fileName,
			mimeType,
			size: data.length,
			data,
			amount: deal.amount,
			installments: last?.installments ?? 3,
			conditions: last?.conditions ?? null,
			uploadedById: req.user.id,
		},
		select: proposalSelect,
	});
	await prisma.activity.create({
		data: {
			dealId,
			type: "SYSTEM",
			title: `Proposta v${proposal.version} anexada`,
			body: fileName,
			authorId: req.user.id,
			completedAt: new Date(),
		},
	});
	return ok(res, proposal, undefined, 201);
});

proposalsRouter.get("/proposals/:id/file", async (req, res) => {
	const proposal = await prisma.proposal.findUnique({ where: { id: req.params.id } });
	if (!proposal) throw notFound("Proposta");
	res.setHeader("content-type", proposal.mimeType);
	res.setHeader("content-disposition", `attachment; filename*=UTF-8''${encodeURIComponent(proposal.fileName)}`);
	return res.send(Buffer.from(proposal.data));
});

proposalsRouter.patch("/proposals/:id", async (req, res) => {
	const body = parse(
		z.object({
			status: z.enum(["DRAFT", "SENT", "ACCEPTED", "REJECTED"]).optional(),
			sentAt: z.coerce.date().optional(),
			amount: z.coerce.number().min(0).nullish(),
			installments: z.coerce.number().int().min(1, "Mínimo de 1 parcela").max(60).optional(),
			conditions: z
				.string()
				.trim()
				.max(4000)
				.nullish()
				.transform((v) => v || null),
		}),
		req.body,
	);
	const current = await prisma.proposal.findUnique({
		where: { id: req.params.id },
		include: { deal: { select: { id: true, ownerId: true } } },
	});
	if (!current) throw notFound("Proposta");
	const { sentAt: sentInput, ...rest } = body;
	const data: Record<string, unknown> = { ...rest };
	const sending = body.status === "SENT" && current.status !== "SENT";
	if (sending || (sentInput && current.status === "SENT")) {
		const sentAt = sentInput ?? new Date();
		data.sentAt = sentAt;
		data.validUntil = new Date(sentAt.getTime() + PROPOSAL_VALID_DAYS * DAY);
	}
	const proposal = await prisma.proposal.update({ where: { id: current.id }, data, select: proposalSelect });
	if (sending && proposal.sentAt) {
		// Data de envio automática e lembrete de FUP para o responsável
		await prisma.deal.update({
			where: { id: current.dealId },
			data: { proposalSentAt: proposal.sentAt, lastContactAt: proposal.sentAt },
		});
		await prisma.activity.createMany({
			data: [
				{
					dealId: current.dealId,
					type: "SYSTEM",
					title: `Proposta v${proposal.version} enviada`,
					body: proposal.validUntil ? `Válida até ${proposal.validUntil.toLocaleDateString("pt-BR")}` : null,
					authorId: req.user.id,
					completedAt: new Date(),
				},
				{
					dealId: current.dealId,
					type: "FOLLOW_UP",
					title: `FUP da proposta v${proposal.version}`,
					dueAt: new Date(proposal.sentAt.getTime() + FOLLOW_UP_AFTER_DAYS * DAY),
					assigneeId: current.deal.ownerId ?? req.user.id,
					authorId: req.user.id,
				},
			],
		});
	}
	if (body.status && body.status !== current.status && body.status !== "SENT") {
		const labels = { DRAFT: "voltou para rascunho", ACCEPTED: "aceita", REJECTED: "recusada" } as const;
		await prisma.activity.create({
			data: {
				dealId: current.dealId,
				type: "SYSTEM",
				title: `Proposta v${proposal.version} ${labels[body.status]}`,
				authorId: req.user.id,
				completedAt: new Date(),
			},
		});
	}
	return ok(res, proposal);
});

proposalsRouter.delete("/proposals/:id", async (req, res) => {
	const current = await prisma.proposal.findUnique({
		where: { id: req.params.id },
		select: { id: true, status: true, uploadedById: true },
	});
	if (!current) throw notFound("Proposta");
	if (current.status !== "DRAFT") throw new HttpError(409, "Só dá para excluir proposta que ainda não foi enviada");
	if (!isManager(req.user) && current.uploadedById !== req.user.id)
		throw new HttpError(403, "Só quem anexou ou a gestão exclui a proposta");
	await prisma.proposal.delete({ where: { id: current.id } });
	return ok(res, { ok: true });
});

/** Proposta gerada a partir do modelo do serviço (HTML para imprimir ou salvar em PDF). */
proposalsRouter.get("/deals/:id/proposal-document", async (req, res) => {
	const deal = await prisma.deal.findUnique({
		where: { id: Number(req.params.id) },
		select: {
			pricing: true,
			amount: true,
			assumptions: true,
			company: { select: { name: true, cnpj: true } },
			contact: { select: { name: true } },
			service: { select: { name: true, pricingModel: true, proposalTemplate: true } },
			owner: { select: { name: true } },
		},
	});
	if (!deal) throw notFound("Negócio");
	const html = renderProposalHtml({
		...deal,
		pricing: (deal.pricing ?? {}) as Pricing,
		amount: Number(deal.amount),
	});
	res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'");
	res.type("html").send(html);
});
