import { Router } from "express";
import { z } from "zod";
import type { AuthUser } from "../../lib/auth.js";
import type { WhatsappConsent } from "../../lib/db.js";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { getSettings } from "../../lib/settings.js";
import { requireManager } from "../../middlewares/auth.js";
import { parseCsv, toCsv } from "./csv.js";
import { humanizeText } from "./humanize.js";
import { isAiOutreachEnabled, researchAndWrite } from "./outreach.ai.js";
import { applyLink, classifyReply, outreachLink, whatsappNumber } from "./outreach.text.js";
import { type QueuePhoneState, assignSenders, parseQueueDate, phoneStateFromRow, summarizeSenders } from "./queue.js";

/**
 * Prospecção pelo WhatsApp: pesquisa da empresa e mensagem com IA, envio em um clique pelo WhatsApp do vendedor,
 * aceite (opt-in) gravado com data e texto, e a ponte com a fila do OpenBot (exportar e importar CSV).
 */
export const outreachRouter = Router();

const CONSENTS = ["PENDING", "OPTED_IN", "OPTED_OUT", "WRONG_NUMBER"] as const;
const BLOCKED: WhatsappConsent[] = ["OPTED_OUT"];

// Limite simples por pessoa para conter o custo da IA
const usage = new Map<string, number[]>();
function checkLimit(userId: string) {
	const hourAgo = Date.now() - 60 * 60 * 1000;
	const recent = (usage.get(userId) ?? []).filter((t) => t > hourAgo);
	if (recent.length >= 30) throw new HttpError(429, "Limite de 30 pesquisas por hora atingido. Tente mais tarde.");
	recent.push(Date.now());
	usage.set(userId, recent);
}

type Target = { kind: "deal" | "prospect"; id: number };

async function loadTarget(target: Target) {
	const select = {
		id: true,
		serviceId: true,
		ownerId: true,
		company: {
			select: { id: true, name: true, website: true, city: true, state: true, segment: true, contractsQty: true },
		},
		contact: { select: { name: true } },
		service: { select: { name: true, description: true } },
	} as const;
	const row =
		target.kind === "deal"
			? await prisma.deal.findUnique({ where: { id: target.id }, select })
			: await prisma.prospect.findUnique({ where: { id: target.id }, select });
	if (!row) throw notFound(target.kind === "deal" ? "Negócio" : "Prospect");
	return row;
}

async function generate(target: Target, user: AuthUser) {
	if (!isAiOutreachEnabled())
		throw new HttpError(400, "A IA ainda não foi configurada no servidor (ANTHROPIC_API_KEY)");
	checkLimit(user.id);
	const row = await loadTarget(target);
	const [catalog, playbook, settings, sender] = await Promise.all([
		prisma.service.findMany({
			where: { active: true },
			select: { name: true, description: true },
			orderBy: { sortOrder: "asc" },
		}),
		prisma.playbookItem.findMany({
			where: { active: true, kind: { in: ["SCRIPT", "TIP"] }, OR: [{ serviceId: row.serviceId }, { serviceId: null }] },
			select: { title: true, body: true },
			orderBy: { sortOrder: "asc" },
			take: 4,
		}),
		getSettings(),
		prisma.user.findUnique({ where: { id: user.id }, select: { name: true } }),
	]);
	const result = await researchAndWrite({
		company: row.company,
		firstName: row.contact?.name.split(" ")[0] ?? null,
		senderName: sender?.name.split(" ")[0] ?? "Time LocX",
		service: row.service,
		catalog,
		playbook: playbook.map((p) => `${p.title}: ${p.body.slice(0, 300)}`),
	});
	if (!result) throw new HttpError(502, "A IA não conseguiu gerar agora. Tente de novo em instantes.");
	const serviceName = catalog.find((s) => s.name === result.suggestedService)?.name ?? row.service?.name ?? null;
	const message = applyLink(humanizeText(result.message), outreachLink(settings.outreachBaseUrl, serviceName));
	const now = new Date();
	const research = `${result.research.trim()}\n\nServiço sugerido: ${result.suggestedService}${result.usedWeb ? "" : "\n(Sem busca na web: só com os dados do CRM)"}`;
	await prisma.company.update({ where: { id: row.company.id }, data: { aiResearch: research, aiResearchAt: now } });
	if (target.kind === "deal")
		await prisma.deal.update({ where: { id: target.id }, data: { aiMessage: message, aiMessageAt: now } });
	else await prisma.prospect.update({ where: { id: target.id }, data: { aiMessage: message, aiMessageAt: now } });
	return { research, researchAt: now, message, messageAt: now, suggestedService: result.suggestedService };
}

const kindParam = (value: string): Target["kind"] => {
	if (value === "deals") return "deal";
	if (value === "prospects") return "prospect";
	throw notFound("Página");
};

outreachRouter.get("/outreach/status", async (_req, res) => ok(res, { aiEnabled: isAiOutreachEnabled() }));

outreachRouter.post("/outreach/:kind/:id/generate", async (req, res) =>
	ok(res, await generate({ kind: kindParam(req.params.kind), id: Number(req.params.id) }, req.user)),
);

// O vendedor ajusta a mensagem antes de enviar
outreachRouter.put("/outreach/:kind/:id/message", async (req, res) => {
	const kind = kindParam(req.params.kind);
	const id = Number(req.params.id);
	const { message } = parse(z.object({ message: z.string().trim().max(1500) }), req.body);
	const data = { aiMessage: message || null };
	if (kind === "deal") await prisma.deal.update({ where: { id }, data });
	else await prisma.prospect.update({ where: { id }, data });
	return ok(res, data);
});

/** Registra o envio feito pelo WhatsApp do vendedor (o clique abre o WhatsApp com a mensagem pronta). */
outreachRouter.post("/outreach/:kind/:id/sent", async (req, res) => {
	const kind = kindParam(req.params.kind);
	const id = Number(req.params.id);
	const body = parse(
		z.object({ contactId: z.coerce.number().int(), phone: z.string().max(40), message: z.string().max(1500) }),
		req.body,
	);
	const contact = await prisma.contact.findUnique({ where: { id: body.contactId } });
	if (!contact) throw notFound("Contato");
	if (BLOCKED.includes(contact.whatsappConsent))
		throw new HttpError(409, "Este contato pediu para não receber mensagens pelo WhatsApp");
	if (!whatsappNumber(body.phone)) throw new HttpError(400, "Telefone inválido para o WhatsApp");
	const now = new Date();
	if (kind === "deal") {
		await prisma.$transaction([
			prisma.activity.create({
				data: {
					dealId: id,
					type: "WHATSAPP",
					title: `WhatsApp enviado para ${contact.name}`,
					body: body.message,
					authorId: req.user.id,
					completedAt: now,
				},
			}),
			prisma.deal.update({ where: { id }, data: { lastContactAt: now } }),
		]);
	} else {
		await prisma.$transaction([
			prisma.prospectAttempt.create({
				data: {
					prospectId: id,
					channel: "WHATSAPP",
					outcome: "NO_ANSWER",
					note: `Mensagem enviada: ${body.message.slice(0, 1500)}`,
					userId: req.user.id,
				},
			}),
			prisma.prospect.update({ where: { id }, data: { lastAttemptAt: now } }),
			prisma.prospect.updateMany({ where: { id, status: "NEW" }, data: { status: "CONTACTING" } }),
		]);
	}
	return ok(res, { sentAt: now });
});

/** Aceite do WhatsApp: sim, não (bloqueia para sempre) ou pessoa errada, com data e o texto exato da resposta. */
outreachRouter.put("/contacts/:id/whatsapp", async (req, res) => {
	const id = Number(req.params.id);
	const body = parse(
		z.object({
			consent: z.enum(CONSENTS),
			text: z.string().trim().max(4000).nullish(),
			dealId: z.coerce.number().int().nullish(),
		}),
		req.body,
	);
	const contact = await prisma.contact.update({
		where: { id },
		data: {
			whatsappConsent: body.consent,
			whatsappConsentAt: body.consent === "PENDING" ? null : new Date(),
			whatsappConsentText: body.consent === "PENDING" ? null : (body.text ?? null),
		},
	});
	const labels = {
		PENDING: "sem resposta",
		OPTED_IN: "aceitou",
		OPTED_OUT: "pediu para sair",
		WRONG_NUMBER: "número errado",
	};
	if (body.dealId)
		await prisma.activity.create({
			data: {
				dealId: body.dealId,
				type: "WHATSAPP",
				title: `WhatsApp de ${contact.name}: ${labels[body.consent]}`,
				body: body.text ?? null,
				authorId: req.user.id,
				completedAt: new Date(),
			},
		});
	return ok(res, contact);
});

outreachRouter.post("/outreach/classify", async (req, res) => {
	const { text, contactName } = parse(
		z.object({ text: z.string().max(4000), contactName: z.string().max(200).nullish() }),
		req.body,
	);
	return ok(res, { consent: classifyReply(text, contactName) });
});

// ---- Ponte com o OpenBot (fila.csv) ----

const QUEUE_HEADER = [
	"id_crm",
	"numero_envio",
	"empresa",
	"site",
	"cidade",
	"primeiro_nome",
	"telefone_1",
	"telefone_2",
	"telefone_3",
	"telefone_da_vez",
	"situacao_tel_1",
	"situacao_tel_2",
	"situacao_tel_3",
	"telefone_validado",
	"solucao",
	"origem_dado",
	"status",
	"resumo",
	"mensagem",
	"enviado_em",
	"lembrete_em",
	"resposta",
	"resultado",
	"optin_em",
];

/** Exporta prospects com telefone e sem bloqueio no formato da fila do OpenBot (só dados mínimos). */
outreachRouter.get("/outreach/queue.csv", requireManager, async (req, res) => {
	const ids = String(req.query.ids ?? "")
		.split(",")
		.map(Number)
		.filter((n) => Number.isInteger(n) && n > 0);
	const prospects = await prisma.prospect.findMany({
		where: {
			...(ids.length ? { id: { in: ids } } : { status: { in: ["NEW", "CONTACTING"] } }),
			contact: { phone: { not: null }, whatsappConsent: { notIn: ["OPTED_OUT", "WRONG_NUMBER"] } },
		},
		select: {
			id: true,
			aiMessage: true,
			whatsappSender: true,
			whatsappResearch: true,
			whatsappSentAt: true,
			whatsappReminderAt: true,
			whatsappPhoneState: true,
			company: { select: { name: true, website: true, city: true, state: true } },
			contact: { select: { name: true, phone: true, phone2: true, phone3: true, dataOrigin: true } },
			service: { select: { name: true } },
		},
		orderBy: { id: "asc" },
		take: 500,
	});
	const rows = prospects.filter((p) =>
		[p.contact?.phone, p.contact?.phone2, p.contact?.phone3].some((ph) => whatsappNumber(ph)),
	);
	// Cada contato fica preso a um número de envio: quem ainda não tem recebe o número com menos contatos
	const { outreachSenders } = await getSettings();
	const missing = rows.filter((p) => !p.whatsappSender || !outreachSenders.includes(p.whatsappSender));
	if (missing.length) {
		const load = await prisma.prospect.groupBy({
			by: ["whatsappSender"],
			where: { whatsappSender: { in: outreachSenders } },
			_count: { _all: true },
		});
		const counts = Object.fromEntries(load.map((l) => [l.whatsappSender ?? "", l._count._all]));
		const assigned = assignSenders(
			missing.map((p) => p.id),
			outreachSenders,
			counts,
		);
		for (const p of missing) {
			const sender = assigned.get(p.id) ?? null;
			if (!sender) continue;
			p.whatsappSender = sender;
			await prisma.prospect.update({ where: { id: p.id }, data: { whatsappSender: sender } });
		}
	}
	const iso = (d: Date | null) => (d ? d.toISOString() : null);
	const csv = toCsv(
		QUEUE_HEADER,
		rows.map((p) => {
			const state = p.whatsappPhoneState as QueuePhoneState | null;
			return {
				id_crm: p.id,
				empresa: p.company.name,
				site: p.company.website,
				cidade: [p.company.city, p.company.state].filter(Boolean).join("/"),
				primeiro_nome: p.contact?.name.split(" ")[0],
				telefone_1: whatsappNumber(p.contact?.phone),
				telefone_2: whatsappNumber(p.contact?.phone2),
				telefone_3: whatsappNumber(p.contact?.phone3),
				solucao: p.service?.name,
				origem_dado: p.contact?.dataOrigin,
				status: p.whatsappSentAt ? "enviado" : p.aiMessage ? "redigido" : "novo",
				numero_envio: p.whatsappSender,
				telefone_da_vez: state?.current ?? null,
				situacao_tel_1: state?.phones[0] ?? null,
				situacao_tel_2: state?.phones[1] ?? null,
				situacao_tel_3: state?.phones[2] ?? null,
				resumo: p.whatsappResearch,
				mensagem: p.aiMessage,
				enviado_em: iso(p.whatsappSentAt),
				lembrete_em: iso(p.whatsappReminderAt),
			};
		}),
	);
	res.setHeader("content-type", "text/csv; charset=utf-8");
	res.setHeader("content-disposition", 'attachment; filename="fila.csv"');
	return res.send(`﻿${csv}`);
});

const RESULTS: Record<
	string,
	{
		consent: WhatsappConsent | null;
		outcome: "NO_ANSWER" | "CALL_BACK" | "NOT_INTERESTED" | "WRONG_CONTACT";
		label: string;
	}
> = {
	sim: { consent: "OPTED_IN", outcome: "CALL_BACK", label: "aceitou receber conteúdos" },
	nao: { consent: "OPTED_OUT", outcome: "NOT_INTERESTED", label: "pediu para sair" },
	pergunta: { consent: null, outcome: "CALL_BACK", label: "fez uma pergunta" },
	pessoa_errada: { consent: "WRONG_NUMBER", outcome: "WRONG_CONTACT", label: "pessoa errada" },
	nao_localizado: { consent: "WRONG_NUMBER", outcome: "WRONG_CONTACT", label: "não localizado nos 3 telefones" },
	sem_resposta: { consent: null, outcome: "NO_ANSWER", label: "sem resposta" },
};

/** Importa o resultado da fila (toda sexta). Sem "aplicar", só mostra o que mudaria. */
outreachRouter.post("/outreach/queue/import", requireManager, async (req, res) => {
	const body = parse(z.object({ csv: z.string().min(1).max(2_000_000), apply: z.boolean().default(false) }), req.body);
	const rows = parseCsv(body.csv);
	const summary = {
		rows: rows.length,
		updated: 0,
		skipped: 0,
		optedIn: 0,
		optedOut: 0,
		wrong: 0,
		questions: 0,
		errors: [] as string[],
	};
	for (const [index, row] of rows.entries()) {
		const result = RESULTS[(row.resultado || row.status || "").toLowerCase().replace(/\s+/g, "_")];
		const id = Number(row.id_crm);
		if (!result || !Number.isInteger(id)) {
			summary.skipped++;
			continue;
		}
		const prospect = await prisma.prospect.findUnique({
			where: { id },
			select: {
				id: true,
				status: true,
				contactId: true,
				contact: { select: { phone: true, phone2: true, phone3: true } },
			},
		});
		if (!prospect) {
			summary.errors.push(`Linha ${index + 2}: prospect ${id} não encontrado`);
			continue;
		}
		summary.updated++;
		if (result.consent === "OPTED_IN") summary.optedIn++;
		if (result.consent === "OPTED_OUT") summary.optedOut++;
		if (result.consent === "WRONG_NUMBER") summary.wrong++;
		if (row.resultado === "pergunta") summary.questions++;
		if (!body.apply) continue;
		const when = row.optin_em ? new Date(row.optin_em) : new Date();
		// Colunas que os agentes preenchem: número de envio, resumo, envio, lembrete e situação dos telefones
		const sentAt = parseQueueDate(row.enviado_em);
		const reminderAt = parseQueueDate(row.lembrete_em);
		const phoneState = phoneStateFromRow(row);
		const sender = row.numero_envio?.trim().toUpperCase();
		const queueFields = {
			...(sender && /^[A-Z0-9]{1,3}$/.test(sender) ? { whatsappSender: sender } : {}),
			...(row.resumo?.trim() ? { whatsappResearch: row.resumo.trim().slice(0, 4000) } : {}),
			...(sentAt ? { whatsappSentAt: sentAt } : {}),
			...(reminderAt ? { whatsappReminderAt: reminderAt } : {}),
			...(phoneState ? { whatsappPhoneState: phoneState } : {}),
		};
		const validated = row.telefone_validado?.replace(/\D/g, "");
		if (prospect.contactId) {
			const phones = [prospect.contact?.phone, prospect.contact?.phone2, prospect.contact?.phone3];
			const validatedIndex = validated ? phones.findIndex((p) => whatsappNumber(p) === whatsappNumber(validated)) : -1;
			await prisma.contact.update({
				where: { id: prospect.contactId },
				data: {
					...(result.consent
						? {
								whatsappConsent: result.consent,
								whatsappConsentAt: Number.isNaN(when.getTime()) ? new Date() : when,
								whatsappConsentText: row.resposta || null,
							}
						: {}),
					// O telefone validado passa a ser o principal
					...(validatedIndex > 0
						? { phone: phones[validatedIndex], [validatedIndex === 1 ? "phone2" : "phone3"]: phones[0] }
						: {}),
				},
			});
		}
		await prisma.$transaction([
			prisma.prospectAttempt.create({
				data: {
					prospectId: id,
					channel: "WHATSAPP",
					outcome: result.outcome,
					note: `Fila do WhatsApp: ${result.label}${row.resposta ? `. Resposta: "${row.resposta.slice(0, 800)}"` : ""}`,
					userId: req.user.id,
				},
			}),
			prisma.prospect.update({
				where: { id },
				data: {
					...queueFields,
					lastAttemptAt: new Date(),
					...(prospect.status === "HANDED_OFF"
						? {}
						: result.outcome === "NOT_INTERESTED"
							? { status: "DISCARDED", discardReason: "Pediu para sair do WhatsApp" }
							: { status: "CONTACTING" }),
				},
			}),
		]);
	}
	return ok(res, { ...summary, applied: body.apply });
});

/** Telefones bloqueados (optout.csv): o agente confere antes de cada envio. */
outreachRouter.get("/outreach/optout.csv", requireManager, async (_req, res) => {
	const contacts = await prisma.contact.findMany({
		where: { whatsappConsent: { in: BLOCKED } },
		select: { phone: true, phone2: true, phone3: true, whatsappConsentAt: true, whatsappConsentText: true },
		orderBy: { id: "asc" },
	});
	const rows = contacts.flatMap((c) =>
		[c.phone, c.phone2, c.phone3]
			.map((ph) => whatsappNumber(ph))
			.filter((ph): ph is string => !!ph)
			.map((telefone) => ({
				telefone,
				data: c.whatsappConsentAt ? c.whatsappConsentAt.toISOString().slice(0, 10) : null,
				motivo: c.whatsappConsentText ? `pediu para sair: ${c.whatsappConsentText.slice(0, 120)}` : "pediu para sair",
			})),
	);
	res.setHeader("content-type", "text/csv; charset=utf-8");
	res.setHeader("content-disposition", 'attachment; filename="optout.csv"');
	return res.send(`\uFEFF${toCsv(["telefone", "data", "motivo"], rows)}`);
});

/** Painel por número de envio: contatos presos a cada número, enviados (hoje e total), aceites e recusas. */
outreachRouter.get("/outreach/senders", requireManager, async (_req, res) => {
	const { outreachSenders, outreachDailyCap } = await getSettings();
	const prospects = await prisma.prospect.findMany({
		where: { whatsappSender: { not: null } },
		select: {
			whatsappSender: true,
			whatsappSentAt: true,
			contact: { select: { whatsappConsent: true } },
			attempts: { select: { outcome: true }, orderBy: { createdAt: "desc" }, take: 1 },
		},
	});
	const senders = summarizeSenders(
		prospects.map((p) => ({
			sender: p.whatsappSender,
			sentAt: p.whatsappSentAt,
			consent: p.contact?.whatsappConsent ?? null,
			lastOutcome: p.attempts[0]?.outcome ?? null,
		})),
		outreachSenders,
		new Date(),
	);
	return ok(res, { dailyCap: outreachDailyCap, senders });
});
