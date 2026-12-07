import { Router } from "express";
import { webUrl } from "../../config/env.js";
import { ok } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { getSettings } from "../../lib/settings.js";
import { requireManager } from "../../middlewares/auth.js";
import {
	buildRdAuthUrl,
	connectRd,
	disconnectRd,
	getRdConnection,
	isRdApiConfigured,
	rdRedirectUri,
	readRdState,
} from "./rdstation.api.js";

export const rdPublicRouter = Router();
export const rdRouter = Router();

// Volta da autorização do app no RD Station (sem login: o "state" assinado identifica quem conectou)
rdPublicRouter.get("/callback", async (req, res) => {
	try {
		readRdState(String(req.query.state ?? ""));
		await connectRd(String(req.query.code ?? ""));
		return res.redirect(webUrl("/configuracoes?rd=conectado"));
	} catch (error) {
		console.error("Falha ao conectar o RD:", error instanceof Error ? error.message : error);
		return res.redirect(webUrl("/configuracoes?rd=erro"));
	}
});

rdRouter.get("/", requireManager, async (_req, res) => {
	const [connection, settings, logs] = await Promise.all([
		getRdConnection(),
		getSettings(),
		prisma.integrationLog.findMany({
			where: { source: { in: ["rd-station", "inbound"] } },
			orderBy: { createdAt: "desc" },
			take: 20,
			select: { id: true, status: true, message: true, dealId: true, createdAt: true },
		}),
	]);
	return ok(res, {
		configured: isRdApiConfigured(),
		connected: !!connection,
		connectedAt: connection?.connectedAt ?? null,
		callbackUrl: rdRedirectUri(),
		statusField: settings.rdStatusField,
		syncEnabled: settings.rdSyncEnabled,
		logs,
	});
});

rdRouter.post("/connect", requireManager, async (req, res) => ok(res, { url: buildRdAuthUrl(req.user.id) }));

rdRouter.delete("/connection", requireManager, async (_req, res) => {
	await disconnectRd();
	return ok(res, { connected: false });
});
