import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { userSummarySelect } from "../leads/leads.include.js";
import { PROPOSAL_STATUS_LABELS, canMoveProposal, describeProposal, discountFromList } from "./proposals.logic.js";

/** Propostas comerciais do lead: plano, ciclo, valor e situação (rascunho → enviada → aceita/recusada). */
export const proposalsRouter = Router();

const STATUSES = ["DRAFT", "SENT", "ACCEPTED", "REJECTED"] as const;

const bodySchema = z.object({
	plan: z.string({ required_error: "Plano é obrigatório" }).trim().min(1, "Plano é obrigatório").max(60),
	billingCycle: z.enum(["MONTHLY", "ANNUAL"]).default("MONTHLY"),
	monthlyValue: z.coerce
		.number({ required_error: "Valor é obrigatório", invalid_type_error: "Valor inválido" })
		.min(0, "O valor deve ser positivo"),
	validUntil: z.coerce.date({ invalid_type_error: "Data inválida" }).nullish(),
	notes: z
		.string()
		.trim()
		.max(2000)
		.nullish()
		.transform((v) => v || null),
	status: z.enum(STATUSES).optional(),
});

const updateSchema = bodySchema.partial();

const include = { createdBy: { select: userSummarySelect } } satisfies Prisma.ProposalInclude;

function serialize(p: Prisma.ProposalGetPayload<{ include: typeof include }>) {
	return {
		...p,
		monthlyValue: Number(p.monthlyValue),
		discountPct: p.discountPct === null ? null : Number(p.discountPct),
	};
}

function idParam(value: string | undefined) {
	const id = Number(value);
	if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "Id inválido");
	return id;
}

async function listPrice(plan: string, billingCycle: "MONTHLY" | "ANNUAL") {
	const row = await prisma.plan.findUnique({ where: { name: plan } });
	if (!row) return null;
	const price = billingCycle === "ANNUAL" ? row.annualPrice : row.monthlyPrice;
	return price === null ? null : Number(price);
}

/** Proposta enviada: o lead passa a mostrar o plano, o ciclo e o valor dela. */
async function applySent(
	tx: Prisma.TransactionClient,
	leadId: number,
	p: { plan: string; billingCycle: "MONTHLY" | "ANNUAL"; monthlyValue: number },
) {
	await tx.lead.update({
		where: { id: leadId },
		data: { plan: p.plan, billingCycle: p.billingCycle, estimatedValue: p.monthlyValue },
	});
}

proposalsRouter.get("/leads/:id/proposals", async (req, res) => {
	const leadId = idParam(req.params.id);
	const items = await prisma.proposal.findMany({ where: { leadId }, include, orderBy: { createdAt: "desc" } });
	return ok(res, items.map(serialize), items.length);
});

proposalsRouter.post("/leads/:id/proposals", async (req, res) => {
	const leadId = idParam(req.params.id);
	const body = parse(bodySchema, req.body);
	const lead = await prisma.lead.findUnique({ where: { id: leadId }, select: { id: true } });
	if (!lead) throw notFound("Lead");
	const status = body.status === "SENT" ? "SENT" : "DRAFT";
	const discountPct = discountFromList(await listPrice(body.plan, body.billingCycle), body.monthlyValue);
	const proposal = await prisma.$transaction(async (tx) => {
		const created = await tx.proposal.create({
			data: {
				leadId,
				plan: body.plan,
				billingCycle: body.billingCycle,
				monthlyValue: body.monthlyValue,
				discountPct,
				validUntil: body.validUntil ?? null,
				notes: body.notes,
				status,
				sentAt: status === "SENT" ? new Date() : null,
				createdById: req.user.id,
			},
			include,
		});
		const summary = describeProposal({ ...body, discountPct });
		await tx.activity.create({
			data: {
				leadId,
				type: "SYSTEM",
				title: status === "SENT" ? `Proposta enviada: ${summary}` : `Proposta em rascunho: ${summary}`,
				authorId: req.user.id,
				metadata: { proposalId: created.id },
			},
		});
		if (status === "SENT") await applySent(tx, leadId, body);
		return created;
	});
	return ok(res, serialize(proposal), undefined, 201);
});

proposalsRouter.patch("/proposals/:proposalId", async (req, res) => {
	const id = idParam(req.params.proposalId);
	const body = parse(updateSchema, req.body);
	const current = await prisma.proposal.findUnique({ where: { id } });
	if (!current) throw notFound("Proposta");
	const status = body.status ?? current.status;
	if (!canMoveProposal(current.status, status)) {
		throw new HttpError(
			400,
			`A proposta está ${PROPOSAL_STATUS_LABELS[current.status].toLowerCase()} e não pode ir para ${PROPOSAL_STATUS_LABELS[status].toLowerCase()}`,
		);
	}
	const editsTerms = body.plan !== undefined || body.billingCycle !== undefined || body.monthlyValue !== undefined;
	if (editsTerms && current.status !== "DRAFT" && status !== "DRAFT") {
		throw new HttpError(400, "Para mudar plano ou valor de uma proposta enviada, volte-a para rascunho ou crie outra");
	}
	const plan = body.plan ?? current.plan;
	const billingCycle = body.billingCycle ?? current.billingCycle;
	const monthlyValue = body.monthlyValue ?? Number(current.monthlyValue);
	const discountPct = editsTerms
		? discountFromList(await listPrice(plan, billingCycle), monthlyValue)
		: current.discountPct === null
			? null
			: Number(current.discountPct);
	const now = new Date();

	const updated = await prisma.$transaction(async (tx) => {
		const saved = await tx.proposal.update({
			where: { id },
			data: {
				plan,
				billingCycle,
				monthlyValue,
				discountPct,
				...(body.validUntil !== undefined ? { validUntil: body.validUntil } : {}),
				...(body.notes !== undefined ? { notes: body.notes } : {}),
				status,
				...(status === "SENT" && current.status !== "SENT" ? { sentAt: now, decidedAt: null } : {}),
				...(status === "ACCEPTED" || status === "REJECTED" ? { decidedAt: current.decidedAt ?? now } : {}),
				...(status === "DRAFT" ? { sentAt: null, decidedAt: null } : {}),
			},
			include,
		});
		if (status !== current.status) {
			const summary = describeProposal({ plan, billingCycle, monthlyValue, discountPct });
			await tx.activity.create({
				data: {
					leadId: current.leadId,
					type: "SYSTEM",
					title: `Proposta ${PROPOSAL_STATUS_LABELS[status].toLowerCase()}: ${summary}`,
					authorId: req.user.id,
					metadata: { proposalId: id, from: current.status, to: status },
				},
			});
			if (status === "SENT" || status === "ACCEPTED") {
				await applySent(tx, current.leadId, { plan, billingCycle, monthlyValue });
			}
		}
		return saved;
	});
	return ok(res, serialize(updated));
});

proposalsRouter.delete("/proposals/:proposalId", async (req, res) => {
	const id = idParam(req.params.proposalId);
	const current = await prisma.proposal.findUnique({ where: { id } });
	if (!current) throw notFound("Proposta");
	if (current.status !== "DRAFT") throw new HttpError(400, "Só propostas em rascunho podem ser excluídas");
	await prisma.proposal.delete({ where: { id } });
	return ok(res, { id });
});
