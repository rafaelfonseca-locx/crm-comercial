import { Router } from "express";
import { z } from "zod";
import { env } from "../../config/env.js";
import { HttpError, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { getMarker, setMarker } from "../../lib/settings.js";
import { mapService } from "../imports/sheet-mapping.js";
import { notifySafely } from "../notifications/notifications.service.js";

/**
 * Entrada automática de leads (site, RD Station, formulários): cria empresa, contato e negócio em Novo lead,
 * distribui por rodízio entre os executivos ativos e cria a tarefa de primeiro contato em 60 minutos.
 * Protegida pelo token INBOUND_LEADS_TOKEN (cabeçalho x-webhook-token ou ?token=). Sem token configurado, fica desligada.
 */
export const inboundRouter = Router();

const schema = z.object({
	company: z.string().trim().min(1, "Informe a empresa").max(160),
	cnpj: z.string().trim().max(20).nullish(),
	segment: z.string().trim().max(120).nullish(),
	contactName: z.string().trim().max(120).nullish(),
	phone: z.string().trim().max(40).nullish(),
	email: z.string().trim().max(160).nullish(),
	service: z.string().trim().max(160).nullish(),
	message: z.string().trim().max(4000).nullish(),
	source: z.string().trim().max(120).nullish(),
});

/** Próximo executivo do rodízio (papel Executivo, ativos, por ordem de cadastro). */
export async function nextInRotation() {
	const executives = await prisma.user.findMany({
		where: { role: "EXECUTIVE", active: true },
		select: { id: true },
		orderBy: { createdAt: "asc" },
	});
	if (!executives.length) return null;
	const last = await getMarker("inbound:lastExecutive");
	const index = executives.findIndex((e) => e.id === last);
	const next = executives[(index + 1) % executives.length];
	await setMarker("inbound:lastExecutive", next.id);
	return next.id;
}

inboundRouter.post("/leads", async (req, res) => {
	const token = env.INBOUND_LEADS_TOKEN;
	if (!token) throw new HttpError(404, "Entrada de leads desligada");
	if ((req.headers["x-webhook-token"] ?? req.query.token) !== token) throw new HttpError(401, "Token inválido");
	const body = parse(schema, req.body);
	const cnpj = body.cnpj?.replace(/\D/g, "") || null;
	const company =
		(cnpj ? await prisma.company.findUnique({ where: { cnpj } }) : null) ??
		(await prisma.company.findFirst({ where: { name: { equals: body.company, mode: "insensitive" } } })) ??
		(await prisma.company.create({
			data: { name: body.company, cnpj: cnpj && cnpj.length === 14 ? cnpj : null, segment: body.segment ?? null },
		}));
	const contact = body.contactName
		? await prisma.contact.create({
				data: {
					companyId: company.id,
					name: body.contactName,
					phone: body.phone ?? null,
					email: body.email?.includes("@") ? body.email : null,
					isPrimary: (await prisma.contact.count({ where: { companyId: company.id } })) === 0,
				},
			})
		: null;
	const serviceName = mapService(body.service ?? "");
	const service =
		(await prisma.service.findUnique({ where: { name: serviceName } })) ??
		(await prisma.service.findFirst({ where: { active: true }, orderBy: { sortOrder: "asc" } }));
	if (!service) throw new HttpError(500, "Catálogo de serviços vazio");
	const ownerId = company.ownerId ?? (await nextInRotation());
	const now = new Date();
	const deal = await prisma.deal.create({
		data: {
			companyId: company.id,
			serviceId: service.id,
			contactId: contact?.id ?? null,
			ownerId,
			source: body.source ?? "Site",
			assumptions: body.service && serviceName !== body.service ? `Serviço pedido: ${body.service}` : null,
			stageEvents: { create: { toStage: "NEW_LEAD", toStatus: "OPEN" } },
			activities: {
				create: [
					{
						type: "SYSTEM",
						title: `Lead recebido (${body.source ?? "site"})`,
						body: body.message ?? null,
						completedAt: now,
					},
					{
						type: "CALL",
						title: "Primeiro contato com o lead",
						body: "Lead novo: o ideal é falar em até 60 minutos.",
						dueAt: new Date(now.getTime() + 60 * 60 * 1000),
						assigneeId: ownerId,
					},
				],
			},
		},
	});
	notifySafely([ownerId], {
		type: "INBOUND_LEAD",
		title: `Lead novo: ${company.name}`,
		body: [service.name, body.message].filter(Boolean).join(" · "),
		dealId: deal.id,
	});
	return ok(res, { dealId: deal.id, ownerId }, undefined, 201);
});
