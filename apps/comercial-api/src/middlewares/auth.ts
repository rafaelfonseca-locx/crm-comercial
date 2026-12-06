import type { NextFunction, Request, Response } from "express";
import { type AuthUser, verifyToken } from "../lib/auth.js";
import type { Role } from "../lib/db.js";
import { HttpError } from "../lib/http.js";
import { prisma } from "../lib/prisma.js";

declare global {
	namespace Express {
		interface Request {
			user: AuthUser;
		}
	}
}

/** Rotas liberadas enquanto a troca de senha é obrigatória: ver e atualizar o próprio perfil. */
function isPasswordChangeRoute(req: Request) {
	const path = req.originalUrl.split("?")[0].replace(/\/+$/, "");
	return path === "/api/auth/me" && (req.method === "GET" || req.method === "PATCH");
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
	const header = req.headers.authorization;
	if (!header?.startsWith("Bearer ")) throw new HttpError(401, "Faça login para continuar");
	let auth: AuthUser;
	try {
		auth = verifyToken(header.slice(7));
	} catch {
		throw new HttpError(401, "Sessão expirada. Faça login novamente");
	}
	const user = await prisma.user.findUnique({
		where: { id: auth.id },
		select: { id: true, role: true, name: true, active: true, mustChangePassword: true },
	});
	if (!user?.active) throw new HttpError(401, "Usuário inativo");
	if (user.mustChangePassword && !isPasswordChangeRoute(req)) {
		throw new HttpError(403, "Troque sua senha para continuar", { code: "MUST_CHANGE_PASSWORD" });
	}
	req.user = { id: user.id, role: user.role, name: user.name };
	next();
}

/** Perfis que veem e gerenciam tudo: metas, catálogo, equipe e painéis de gestão. */
export const MANAGER_ROLES: Role[] = ["ADMIN", "DIRECTOR", "MANAGER"];
export const isManager = (user: AuthUser) => MANAGER_ROLES.includes(user.role);

export const requireManager = (req: Request, _res: Response, next: NextFunction) => {
	if (!isManager(req.user)) throw new HttpError(403, "Você não tem permissão para realizar esta ação.");
	next();
};
