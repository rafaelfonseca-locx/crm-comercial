import { Router } from "express";
import { z } from "zod";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { markFirstContact } from "../leads/leads.service.js";
import { isAiOutreachEnabled, researchAndWrite } from "./outreach.ai.js";
import { applyLink, classifyReply, outreachLink, whatsappNumber } from "./outreach.text.js";

/**
 * Abordagem pelo WhatsApp no lead (mesmo desenho do CRM comercial): a IA pesquisa a holding e escreve a mensagem,
 * o vendedor ajusta e envia pelo próprio WhatsApp em um clique, e o CRM grava o aceite (opt-in) com data e texto.
 * Quem pede para sair fica bloqueado.
 */
export const outreachRouter = Router();

/** Página do link nas mensagens (recebe os UTMs whatsapp / prospeccao / re-patrimonial-aaaa-mm). */
export const OUTREACH_BASE_URL = "https://www.locx.com.br/holding";

const CONSENTS = ["PENDING", "OPTED_IN", "OPTED_OUT", "WRONG_NUMBER"] as const;
const CONSENT_LABELS: Record<(typeof CONSENTS)[number], string> = {
	PENDING: "sem resposta",
	OPTED_IN: "aceitou receber conteúdos",
	OPTED_OUT: "pediu para sair",
	WRONG_NUMBER: "número errado",
};

// Limite simples por pessoa para conter o custo da IA
const usage = new Map<string, number[]>();
function checkLimit(userId: string) {
	const hourAgo = Date.now() - 60 * 60 * 1000;
	const recent = (usage.get(userId) ?? []).filter((t) => t > hourAgo);
	if (recent.length >= 30) throw new HttpError(429, "Limite de 30 pesquisas por hora atingido. Tente mais tarde.");
	recent.push(Date.now());
	usage.set(userId, recent);
}

const leadId = (value: string) => {
	const id = Number(value);
	if (!Number.isInteger(id) || id <= 0) throw notFound("Lead");
	return id;
};

outreachRouter.get("/outreach/status", async (_req, res) => ok(res, { aiEnabled: isAiOutreachEnabled() }));

outreachRouter.post("/outreach/classify", async (req, res) => {
	const { text } = parse(z.object({ text: z.string().max(1000) }), req.body);
	return ok(res, { consent: classifyReply(text) });
});

outreachRouter.post("/leads/:id/outreach/generate", async (req, res) => {
	if (!isAiOutreachEnabled())
		throw new HttpError(400, "A IA ainda não foi configurada no servidor (ANTHROPIC_API_KEY)");
	const id = leadId(req.params.id);
	checkLimit(req.user.id);
	const [lead, sender] = await Promise.all([
		prisma.lead.findUnique({
			where: { id },
			select: { name: true, companyName: true, website: true, city: true, state: true, segment: true },
		}),
		prisma.user.findUnique({ where: { id: req.user.id }, select: { name: true } }),
	]);
	if (!lead) throw notFound("Lead");
	const result = await researchAndWrite({
		company: {
			name: lead.companyName,
			website: lead.website,
			city: lead.city,
			state: lead.state,
			segment: lead.segment,
		},
		firstName: lead.name.split(" ")[0] || null,
		senderName: sender?.name.split(" ")[0] ?? "Time LocX",
		playbook: [],
	});
	if (!result) throw new HttpError(502, "A IA não conseguiu gerar agora. Tente de novo em instantes.");
	const message = applyLink(result.message, outreachLink(OUTREACH_BASE_URL, "RE Patrimonial"));
	const research = `${result.research.trim()}${result.usedWeb ? "" : "\n(Sem busca na web: só com os dados do CRM)"}`;
	const now = new Date();
	await prisma.lead.update({ where: { id }, data: { aiResearch: research, aiMessage: message, aiMessageAt: now } });
	return ok(res, { research, message, messageAt: now });
});

// O vendedor ajusta a mensagem antes de enviar
outreachRouter.put("/leads/:id/outreach/message", async (req, res) => {
	const id = leadId(req.params.id);
	const { message } = parse(z.object({ message: z.string().trim().max(1500) }), req.body);
	await prisma.lead.update({ where: { id }, data: { aiMessage: message || null } });
	return ok(res, { aiMessage: message || null });
});

/** Registra o envio feito pelo WhatsApp do vendedor (o clique abre o WhatsApp com a mensagem pronta). */
outreachRouter.post("/leads/:id/outreach/sent", async (req, res) => {
	const id = leadId(req.params.id);
	const body = parse(z.object({ phone: z.string().max(40), message: z.string().max(1500) }), req.body);
	const lead = await prisma.lead.findUnique({ where: { id }, select: { name: true, whatsappConsent: true } });
	if (!lead) throw notFound("Lead");
	if (lead.whatsappConsent === "OPTED_OUT")
		throw new HttpError(409, "Este lead pediu para não receber mensagens pelo WhatsApp");
	if (!whatsappNumber(body.phone)) throw new HttpError(400, "Telefone inválido para o WhatsApp");
	const now = new Date();
	await prisma.$transaction(async (tx) => {
		await tx.activity.create({
			data: {
				leadId: id,
				type: "WHATSAPP",
				title: `WhatsApp enviado para ${lead.name}`,
				body: body.message,
				authorId: req.user.id,
				completedAt: now,
				metadata: { kind: "OUTREACH" },
			},
		});
		await markFirstContact(tx, id, now);
	});
	return ok(res, { sentAt: now });
});

/** Aceite do WhatsApp: sim, não (bloqueia) ou número errado, com data e o texto exato da resposta. */
outreachRouter.put("/leads/:id/whatsapp", async (req, res) => {
	const id = leadId(req.params.id);
	const body = parse(z.object({ consent: z.enum(CONSENTS), text: z.string().trim().max(1000).nullish() }), req.body);
	const pending = body.consent === "PENDING";
	const lead = await prisma.lead.update({
		where: { id },
		data: {
			whatsappConsent: body.consent,
			whatsappConsentAt: pending ? null : new Date(),
			whatsappConsentText: pending ? null : (body.text ?? null),
		},
		select: { id: true, name: true, whatsappConsent: true, whatsappConsentAt: true, whatsappConsentText: true },
	});
	await prisma.activity.create({
		data: {
			leadId: id,
			type: "WHATSAPP",
			title: `WhatsApp de ${lead.name}: ${CONSENT_LABELS[body.consent]}`,
			body: body.text ?? null,
			authorId: req.user.id,
			completedAt: new Date(),
		},
	});
	return ok(res, lead);
});
