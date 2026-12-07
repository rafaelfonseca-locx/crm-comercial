import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { syncLeadToRdSafely } from "../integrations/rdstation.api.js";
import { leadListInclude, serializeLead, userSummarySelect } from "../leads/leads.include.js";
import { HEALTH_LABELS, healthSchema, pendingPostSaleTasks } from "./postsale.js";

export const postsaleRouter = Router();

const DAY = 24 * 60 * 60 * 1000;
const UPCOMING_DAYS = 14;

const overviewQuerySchema = z.object({ mine: z.enum(["true", "false"]).optional() });

const leadSummarySelect = { id: true, name: true, companyName: true } satisfies Prisma.LeadSelect;

postsaleRouter.get("/postsale", async (req, res) => {
	const { mine } = parse(overviewQuerySchema, req.query);
	const now = new Date();
	const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
	const upcomingLimit = new Date(now.getTime() + UPCOMING_DAYS * DAY);
	const customerFilter: Prisma.LeadWhereInput = {
		kind: "PROSPECT",
		status: "WON",
		...(mine === "true" ? { ownerId: req.user.id } : {}),
	};
	const taskFilter: Prisma.ActivityWhereInput = {
		...pendingPostSaleTasks(),
		lead: { status: "WON" },
		...(mine === "true" ? { assigneeId: req.user.id } : {}),
	};
	const taskSelect = {
		id: true,
		leadId: true,
		title: true,
		dueAt: true,
		assignee: { select: userSummarySelect },
		lead: { select: leadSummarySelect },
	} satisfies Prisma.ActivitySelect;

	const [customers, overdue, upcoming, churns] = await Promise.all([
		prisma.lead.findMany({
			where: { ...customerFilter, OR: [{ health: null }, { health: { not: "CHURNED" } }] },
			orderBy: { wonAt: "desc" },
			select: {
				...leadSummarySelect,
				plan: true,
				estimatedValue: true,
				wonAt: true,
				health: true,
				healthUpdatedAt: true,
				owner: { select: userSummarySelect },
				activities: {
					where: pendingPostSaleTasks(),
					orderBy: { dueAt: "asc" },
					take: 1,
					select: { id: true, title: true, dueAt: true },
				},
			},
		}),
		prisma.activity.findMany({
			where: { ...taskFilter, dueAt: { lt: now } },
			orderBy: { dueAt: "asc" },
			select: taskSelect,
		}),
		prisma.activity.findMany({
			where: { ...taskFilter, dueAt: { gte: now, lt: upcomingLimit } },
			orderBy: { dueAt: "asc" },
			select: taskSelect,
		}),
		prisma.lead.findMany({
			where: { ...customerFilter, health: "CHURNED", churnedAt: { gte: startOfMonth } },
			orderBy: { churnedAt: "desc" },
			select: {
				...leadSummarySelect,
				estimatedValue: true,
				churnReason: true,
				churnDetail: true,
				churnedAt: true,
				owner: { select: userSummarySelect },
			},
		}),
	]);

	const counts = { HEALTHY: 0, ATTENTION: 0, AT_RISK: 0, CHURNED: 0 };
	for (const c of customers) counts[c.health ?? "HEALTHY"]++;
	counts.CHURNED = churns.length;

	return ok(res, {
		counts,
		customers: customers.map(({ activities, ...c }) => ({
			...c,
			health: c.health ?? "HEALTHY",
			estimatedValue: c.estimatedValue === null ? null : Number(c.estimatedValue),
			nextTask: activities[0] ?? null,
		})),
		overdue,
		upcoming,
		churns: churns.map((c) => ({
			...c,
			estimatedValue: c.estimatedValue === null ? null : Number(c.estimatedValue),
		})),
	});
});

postsaleRouter.patch("/postsale/:leadId/health", async (req, res) => {
	const leadId = Number(req.params.leadId);
	if (!Number.isInteger(leadId) || leadId <= 0) throw new HttpError(400, "Id de lead inválido");
	const data = parse(healthSchema, req.body);

	const lead = await prisma.lead.findUnique({ where: { id: leadId } });
	if (!lead) throw notFound("Lead");
	if (lead.kind !== "PROSPECT" || lead.status !== "WON") {
		throw new HttpError(400, "Só clientes com venda ganha têm acompanhamento de pós-venda");
	}

	const now = new Date();
	const churned = data.health === "CHURNED";
	const details = [
		churned ? `Motivo: ${data.churnReason}` : null,
		churned ? data.churnDetail : null,
		data.note || null,
	].filter(Boolean);

	await prisma.$transaction(async (tx) => {
		await tx.lead.update({
			where: { id: leadId },
			data: {
				health: data.health,
				healthUpdatedAt: now,
				churnReason: churned ? data.churnReason : null,
				churnDetail: churned ? data.churnDetail : null,
				churnedAt: churned ? (lead.health === "CHURNED" ? lead.churnedAt : now) : null,
			},
		});
		// Cliente que cancelou não precisa mais dos check-ins pendentes
		if (churned) await tx.activity.deleteMany({ where: pendingPostSaleTasks(leadId) });
		await tx.activity.create({
			data: {
				leadId,
				type: "NOTE",
				title: `Saúde do cliente: ${HEALTH_LABELS[data.health]}`,
				body: details.length ? details.join("\n") : null,
				authorId: req.user.id,
				metadata: { kind: "POSTSALE_HEALTH", from: lead.health, to: data.health },
			},
		});
	});

	// Cancelou ou voltou: o RD passa a tratar como ex-cliente (ou cliente de novo)
	if (churned !== (lead.health === "CHURNED")) syncLeadToRdSafely(leadId);

	const updated = await prisma.lead.findUnique({ where: { id: leadId }, include: leadListInclude });
	if (!updated) throw notFound("Lead");
	return ok(res, serializeLead(updated));
});
