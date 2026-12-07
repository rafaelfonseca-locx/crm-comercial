import { Router } from "express";
import { z } from "zod";
import { env } from "../../config/env.js";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { requireAuth } from "../../middlewares/auth.js";
import { syncGmailForUser } from "./gmail.sync.js";
import {
	FREEBUSY_SCOPE,
	GMAIL_SCOPE,
	buildGoogleAuthUrl,
	connectGoogleAccount,
	disconnectGoogleAccount,
	hasScope,
	isGoogleConfigured,
	queryFreeBusy,
	readGoogleState,
} from "./google.service.js";
import { isAiSummaryEnabled } from "./summary.js";
import { syncMeetingTranscript } from "./transcripts.js";

export const googlePublicRouter = Router();
export const googleRouter = Router();

const webUrl = (path: string) => `${env.WEB_ORIGIN.split(",")[0].trim()}${path}`;

// Volta do consentimento do Google (sem login: o "state" assinado identifica o usuário)
googlePublicRouter.get("/callback", async (req, res) => {
	try {
		if (req.query.error) throw new Error(String(req.query.error));
		const userId = readGoogleState(String(req.query.state ?? ""));
		await connectGoogleAccount(userId, String(req.query.code ?? ""));
		return res.redirect(webUrl("/?google=conectado"));
	} catch (error) {
		console.error("Falha ao conectar o Google:", error instanceof Error ? error.message : error);
		return res.redirect(webUrl("/?google=erro"));
	}
});

googleRouter.use(requireAuth);

googleRouter.get("/status", async (req, res) => {
	const account = await prisma.googleAccount.findUnique({
		where: { userId: req.user.id },
		select: { email: true, scope: true },
	});
	return ok(res, {
		configured: isGoogleConfigured(),
		connected: !!account,
		email: account?.email ?? null,
		aiSummaries: isAiSummaryEnabled(),
		/** Livre/ocupado ao marcar reunião (contas conectadas antes precisam conectar de novo) */
		freeBusy: !!account && hasScope(account.scope, FREEBUSY_SCOPE),
		/** E-mails com clientes no histórico */
		gmail: !!account && hasScope(account.scope, GMAIL_SCOPE),
	});
});

// gmail: true pede também a leitura do Gmail (o Google mostra a permissão a mais na tela de consentimento)
googleRouter.post("/connect", async (req, res) => {
	const { gmail } = parse(z.object({ gmail: z.boolean().optional() }), req.body ?? {});
	const account = await prisma.googleAccount.findUnique({ where: { userId: req.user.id }, select: { scope: true } });
	const keepGmail = !!account && hasScope(account.scope, GMAIL_SCOPE);
	return ok(res, { url: buildGoogleAuthUrl(req.user.id, { gmail: gmail ?? keepGmail }) });
});

/** Horários ocupados do próprio vendedor no intervalo (máximo 14 dias). */
googleRouter.get("/freebusy", async (req, res) => {
	const { start, end } = parse(z.object({ start: z.coerce.date(), end: z.coerce.date() }), req.query);
	if (end <= start || end.getTime() - start.getTime() > 14 * 24 * 60 * 60 * 1000)
		throw new HttpError(400, "Intervalo inválido (até 14 dias)");
	const connected = !!(await prisma.googleAccount.findUnique({ where: { userId: req.user.id }, select: { id: true } }));
	if (!connected || !isGoogleConfigured()) return ok(res, { connected: false, needsReconnect: false, busy: [] });
	try {
		const result = await queryFreeBusy(req.user.id, start, end);
		return ok(res, { connected: true, ...result });
	} catch (error) {
		console.error("Falha ao ler livre/ocupado:", error instanceof Error ? error.message : error);
		return ok(res, { connected: true, needsReconnect: true, busy: [] });
	}
});

/** Lê agora os e-mails novos do Gmail do vendedor (a leitura automática roda a cada 15 minutos). */
googleRouter.post("/gmail/sync", async (req, res) => {
	const account = await prisma.googleAccount.findUnique({
		where: { userId: req.user.id },
		select: { email: true, scope: true },
	});
	if (!account || !hasScope(account.scope, GMAIL_SCOPE))
		throw new HttpError(409, "Ligue os e-mails no histórico em Preferências antes de sincronizar");
	const saved = await syncGmailForUser(req.user.id, account.email);
	return ok(res, { saved });
});

googleRouter.delete("/", async (req, res) => {
	await disconnectGoogleAccount(req.user.id);
	return ok(res, { ok: true });
});

googleRouter.post("/transcripts/:activityId", async (req, res) => {
	const exists = await prisma.activity.findUnique({ where: { id: req.params.activityId }, select: { id: true } });
	if (!exists) throw notFound("Reunião");
	const result = await syncMeetingTranscript(req.params.activityId);
	const messages: Record<string, string> = {
		ready: "Transcrição importada",
		pending: "A transcrição ainda não está pronta no Google. Tente de novo em alguns minutos",
		none: "Essa reunião não foi transcrita no Meet",
		"no-google": "Quem conduziu a reunião precisa conectar o Google em Preferências",
		"no-meeting-code": "Essa reunião não tem link do Google Meet",
	};
	if (result.status !== "ready") throw new HttpError(409, messages[result.status]);
	return ok(res, { message: messages.ready });
});
