import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { decrypt, encrypt } from "../../lib/crypto.js";
import { HttpError } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { getSettings } from "../../lib/settings.js";
import { RD_DECLINE_LABEL, rdFieldsFor, rdFunnelFor, rdTagsFor } from "./rdstation.mapper.js";

/**
 * RD Station Marketing pelo app OAuth da LocX (mesmo desenho do CRM do RE Patrimonial).
 * A cada mudança de situação de um negócio, o CRM atualiza no RD o funil, o campo de situação e as tags
 * do contato, e registra venda ou perda. Falhas ficam no registro da integração e nunca travam o CRM.
 */

const RD_API = "https://api.rd.services";
const TOKEN_KEY = "rdOAuth";

type StoredTokens = { accessToken: string; refreshToken: string; expiresAt: string; connectedAt: string };
type TokenResponse = { access_token: string; refresh_token: string; expires_in: number };

export const isRdApiConfigured = () => !!(env.RD_CLIENT_ID && env.RD_CLIENT_SECRET);
export const rdRedirectUri = () => `${env.PUBLIC_API_URL}/api/integrations/rd-station/callback`;

export function buildRdAuthUrl(userId: string) {
	if (!isRdApiConfigured()) throw new HttpError(400, "O app do RD Station ainda não foi configurado no servidor");
	const state = jwt.sign({ sub: userId, purpose: "rd" }, env.JWT_SECRET, { expiresIn: "10m" });
	const params = new URLSearchParams({ client_id: env.RD_CLIENT_ID ?? "", redirect_uri: rdRedirectUri(), state });
	return `${RD_API}/auth/dialog?${params}`;
}

export function readRdState(state: string) {
	const payload = jwt.verify(state, env.JWT_SECRET) as jwt.JwtPayload;
	if (payload.purpose !== "rd") throw new Error("Estado inválido");
	return String(payload.sub);
}

async function requestTokens(tokenBy: "code" | "refresh_token", value: string) {
	const res = await fetch(`${RD_API}/auth/token?token_by=${tokenBy}`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({
			client_id: env.RD_CLIENT_ID,
			client_secret: env.RD_CLIENT_SECRET,
			[tokenBy === "code" ? "code" : "refresh_token"]: value,
		}),
	});
	if (!res.ok) throw new Error(`RD recusou o token (${res.status})`);
	return (await res.json()) as TokenResponse;
}

async function saveTokens(tokens: TokenResponse, connectedAt = new Date().toISOString()) {
	const value: StoredTokens = {
		accessToken: encrypt(tokens.access_token),
		refreshToken: encrypt(tokens.refresh_token),
		expiresAt: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
		connectedAt,
	};
	await prisma.setting.upsert({ where: { key: TOKEN_KEY }, create: { key: TOKEN_KEY, value }, update: { value } });
}

export async function connectRd(code: string) {
	await saveTokens(await requestTokens("code", code));
}

export async function disconnectRd() {
	await prisma.setting.deleteMany({ where: { key: TOKEN_KEY } });
}

export async function getRdConnection() {
	const setting = await prisma.setting.findUnique({ where: { key: TOKEN_KEY } });
	return setting ? (setting.value as StoredTokens) : null;
}

async function accessToken(force = false) {
	const stored = await getRdConnection();
	if (!stored) return null;
	if (!force && new Date(stored.expiresAt).getTime() > Date.now() + 60_000) return decrypt(stored.accessToken);
	const tokens = await requestTokens("refresh_token", decrypt(stored.refreshToken));
	await saveTokens(tokens, stored.connectedAt);
	return tokens.access_token;
}

async function rdFetch(path: string, init: RequestInit) {
	let token = await accessToken();
	if (!token) return null;
	const call = (t: string) =>
		fetch(`${RD_API}${path}`, {
			...init,
			headers: { ...init.headers, authorization: `Bearer ${t}`, "content-type": "application/json" },
		});
	let res = await call(token);
	if (res.status === 401) {
		token = await accessToken(true);
		if (token) res = await call(token);
	}
	return res;
}

export async function logIntegration(status: "PROCESSED" | "ERROR", message: string, dealId: number | null) {
	await prisma.integrationLog.create({ data: { source: "rd-station", status, message, dealId } });
}

/** E-mail do negócio: contato do negócio ou, se não houver, o contato principal da empresa. */
async function dealForRd(dealId: number) {
	const deal = await prisma.deal.findUnique({
		where: { id: dealId },
		select: {
			id: true,
			stage: true,
			status: true,
			declineReason: true,
			amount: true,
			service: { select: { name: true } },
			owner: { select: { email: true } },
			contact: { select: { email: true } },
			company: {
				select: {
					contacts: { where: { email: { not: null } }, select: { email: true }, orderBy: { isPrimary: "desc" } },
				},
			},
		},
	});
	if (!deal) return null;
	const email = deal.contact?.email ?? deal.company.contacts[0]?.email ?? null;
	return { ...deal, email };
}

export async function syncDealToRd(dealId: number) {
	if (!isRdApiConfigured() || !(await getRdConnection())) return;
	const settings = await getSettings();
	if (!settings.rdSyncEnabled) return;
	const deal = await dealForRd(dealId);
	if (!deal) return;
	if (!deal.email) {
		await logIntegration("ERROR", "Negócio sem contato com e-mail: não foi enviado ao RD", deal.id);
		return;
	}
	const snapshot = {
		stage: deal.stage,
		status: deal.status,
		declineReason: deal.declineReason,
		serviceName: deal.service.name,
	};
	const identifier = encodeURIComponent(`email:${deal.email}`);
	const errors: string[] = [];

	// 1. Campo de situação (atualiza ou cria o contato no RD)
	let res = await rdFetch(`/platform/contacts/${identifier}`, {
		method: "PATCH",
		body: JSON.stringify(rdFieldsFor(snapshot, settings.rdStatusField)),
	});
	if (!res) return;
	if (!res.ok) errors.push(`campo ${settings.rdStatusField} (${res.status}; confira se ele existe no RD)`);

	// 2. Tags: nutrição x declinado com motivo
	res = await rdFetch(`/platform/contacts/${identifier}/tag`, {
		method: "POST",
		body: JSON.stringify({ tags: rdTagsFor(snapshot) }),
	});
	if (res && !res.ok) errors.push(`tags (${res.status})`);

	// 3 e 4. Funil padrão, venda e perda: só se ligado em Configurações (o funil padrão do RD é do CRM RE Patrimonial)
	if (settings.rdUpdateFunnel) {
		// 3. Funil (o responsável precisa ser usuário do RD; se não for, envia sem ele)
		const funnel = rdFunnelFor(snapshot);
		res = await rdFetch(`/platform/contacts/${identifier}/funnels/default`, {
			method: "PUT",
			body: JSON.stringify({ ...funnel, contact_owner_email: deal.owner?.email ?? null }),
		});
		if (res && res.status >= 400 && res.status < 500 && deal.owner)
			res = await rdFetch(`/platform/contacts/${identifier}/funnels/default`, {
				method: "PUT",
				body: JSON.stringify(funnel),
			});
		if (res && !res.ok) errors.push(`funil (${res.status})`);

		// 4. Venda ou perda
		if (deal.status === "WON" || deal.status === "DECLINED") {
			const won = deal.status === "WON";
			const event = won
				? {
						event_type: "SALE",
						event_family: "CDP",
						payload: { email: deal.email, funnel_name: "default", value: Number(deal.amount) },
					}
				: {
						event_type: "OPPORTUNITY_LOST",
						event_family: "CDP",
						payload: {
							email: deal.email,
							funnel_name: "default",
							reason: RD_DECLINE_LABEL[deal.declineReason ?? "OTHER"],
						},
					};
			res = await rdFetch(`/platform/events?event_type=${event.event_type}`, {
				method: "POST",
				body: JSON.stringify(event),
			});
			if (res && !res.ok) errors.push(`${won ? "venda" : "perda"} (${res.status})`);
		}
	}

	if (errors.length) await logIntegration("ERROR", `RD atualizado em parte. Falhou: ${errors.join(", ")}`, deal.id);
	else
		await logIntegration(
			"PROCESSED",
			`RD atualizado: ${rdTagsFor(snapshot)[0].replace("crm-comercial-", "")}`,
			deal.id,
		);
}

// Fila simples: ações em lote viram uma chamada por vez, sem estourar o limite do RD
let queue: Promise<void> = Promise.resolve();

/** Não deixa uma falha no RD atrapalhar a ação no CRM. */
export function syncDealToRdSafely(dealId: number) {
	queue = queue
		.then(() => syncDealToRd(dealId))
		.catch((error) => console.error("Falha ao sincronizar com o RD:", error instanceof Error ? error.message : error));
	return queue;
}
