import { Router } from "express";
import { z } from "zod";
import { env } from "../../config/env.js";
import { HttpError, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { getMarker, getSettings, setMarker } from "../../lib/settings.js";
import { mapService } from "../imports/sheet-mapping.js";
import { notifySafely } from "../notifications/notifications.service.js";
import { isCommercialConversion } from "./conversions.js";
import { productOf } from "./product.js";
import { type Touch, extractLeads, fromRdLead, isRdLead, touchLabel, touchesFromPayload } from "./tracking.js";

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
	jobTitle: z.string().trim().max(120).nullish(),
	website: z.string().trim().max(300).nullish(),
	city: z.string().trim().max(120).nullish(),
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

type LeadInput = z.infer<typeof schema>;

/** Cria (ou atualiza) o lead e grava os pontos de contato. Conversão repetida no mesmo serviço não duplica o negócio. */
async function receiveLead(body: LeadInput, touches: Touch[]) {
	const cnpj = body.cnpj?.replace(/\D/g, "") || null;
	const company =
		(cnpj ? await prisma.company.findUnique({ where: { cnpj } }) : null) ??
		(await prisma.company.findFirst({ where: { name: { equals: body.company, mode: "insensitive" } } })) ??
		(await prisma.company.create({
			data: {
				name: body.company,
				cnpj: cnpj && cnpj.length === 14 ? cnpj : null,
				segment: body.segment ?? null,
				website: body.website ?? null,
				city: body.city ?? null,
			},
		}));
	const email = body.email?.includes("@") ? body.email.toLowerCase() : null;
	const existingContact = email
		? await prisma.contact.findFirst({
				where: { companyId: company.id, email: { equals: email, mode: "insensitive" } },
			})
		: null;
	const contact =
		existingContact ??
		(body.contactName || email
			? await prisma.contact.create({
					data: {
						companyId: company.id,
						name: body.contactName || email?.split("@")[0] || "Contato",
						jobTitle: body.jobTitle ?? null,
						phone: body.phone ?? null,
						email,
						dataOrigin: `Formulário (${body.source ?? "site"})`,
						isPrimary: (await prisma.contact.count({ where: { companyId: company.id } })) === 0,
					},
				})
			: null);
	const serviceName = mapService(body.service ?? "");
	const service =
		(await prisma.service.findUnique({ where: { name: serviceName } })) ??
		(await prisma.service.findFirst({ where: { active: true }, orderBy: { sortOrder: "asc" } }));
	if (!service) throw new HttpError(500, "Catálogo de serviços vazio");
	const now = new Date();
	const last = touches.at(-1);
	const origin = last ? ` · ${touchLabel(last)}` : "";

	// Já existe negócio aberto (ou em stand by) desse serviço: registra a nova conversão como último toque
	const open = await prisma.deal.findFirst({
		where: { companyId: company.id, serviceId: service.id, status: { in: ["OPEN", "STAND_BY"] } },
		select: { id: true, ownerId: true },
		orderBy: { createdAt: "desc" },
	});
	if (open) {
		await prisma.$transaction([
			...touches
				.slice(-1)
				.map((t) => prisma.leadTouch.create({ data: { ...t, companyId: company.id, dealId: open.id } })),
			prisma.activity.create({
				data: {
					dealId: open.id,
					type: "SYSTEM",
					title: `Nova conversão (${body.source ?? "site"})${origin}`,
					body: body.message ?? null,
					completedAt: now,
				},
			}),
		]);
		notifySafely([open.ownerId], {
			type: "INBOUND_LEAD",
			title: `${company.name} converteu de novo`,
			body: [service.name, last ? touchLabel(last) : null, body.message].filter(Boolean).join(" · "),
			dealId: open.id,
		});
		return { dealId: open.id, ownerId: open.ownerId, updated: true };
	}

	const ownerId = company.ownerId ?? (await nextInRotation());
	const deal = await prisma.deal.create({
		data: {
			companyId: company.id,
			serviceId: service.id,
			contactId: contact?.id ?? null,
			ownerId,
			source: body.source ?? "Site",
			assumptions: body.service && serviceName !== body.service ? `Serviço pedido: ${body.service}` : null,
			stageEvents: { create: { toStage: "NEW_LEAD", toStatus: "OPEN" } },
			touches: {
				create: touches.map((t, i) => ({
					...t,
					companyId: company.id,
					createdAt: new Date(now.getTime() - (touches.length - 1 - i)),
				})),
			},
			activities: {
				create: [
					{
						type: "SYSTEM",
						title: `Lead recebido (${body.source ?? "site"})${origin}`,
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
		body: [service.name, last ? touchLabel(last) : null, body.message].filter(Boolean).join(" · "),
		dealId: deal.id,
	});
	return { dealId: deal.id, ownerId, updated: false };
}

/**
 * Aceita um formulário simples (campos acima + utm_source, utm_medium, utm_campaign, utm_content, utm_term, page)
 * ou o webhook do RD Station Marketing (`{ "leads": [...] }`, com primeira e última conversão).
 */
inboundRouter.post("/leads", async (req, res) => {
	const token = env.INBOUND_LEADS_TOKEN;
	if (!token) throw new HttpError(404, "Entrada de leads desligada");
	if ((req.headers["x-webhook-token"] ?? req.query.token) !== token) throw new HttpError(401, "Token inválido");
	const raws = extractLeads(req.body);
	if (!raws.length) throw new HttpError(400, "Nenhum lead no corpo da requisição");
	const { rdLeadConversions } = await getSettings();
	const results = [];
	for (const raw of raws.slice(0, 50)) {
		const touches = touchesFromPayload(raw);
		const conversion = touches.at(-1)?.conversion ?? null;
		// O campo "produto" do formulário decide; sem ele, formulários do RE Patrimonial (ou fora da lista) não viram negócio
		const product = productOf(raw);
		const accepted = product
			? product === "corporativo"
			: !isRdLead(raw) || isCommercialConversion(conversion, rdLeadConversions);
		if (!accepted) {
			await prisma.integrationLog.create({
				data: {
					source: "inbound",
					status: "IGNORED",
					message: product
						? `Formulário marcado como ${product}${conversion ? ` ("${conversion}")` : ""}: não vira negócio no CRM comercial`
						: `Conversão "${conversion}" ignorada: não é formulário do CRM comercial`,
				},
			});
			results.push({ ignored: true, conversion, product });
			continue;
		}
		const body = parse(schema, isRdLead(raw) ? fromRdLead(raw) : raw);
		results.push(await receiveLead(body, touches));
	}
	return ok(res, results.length === 1 ? results[0] : results, undefined, 201);
});
