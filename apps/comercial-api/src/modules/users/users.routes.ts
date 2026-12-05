import { Router } from "express";
import { z } from "zod";
import { hashPassword } from "../../lib/auth.js";
import { HttpError, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { requireManager } from "../../middlewares/auth.js";

export const usersRouter = Router();

const ROLES = ["ADMIN", "DIRECTOR", "MANAGER", "EXECUTIVE", "SDR", "ASSISTANT", "LEGAL"] as const;
const colorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Cor inválida");

const userSelect = {
	id: true,
	name: true,
	email: true,
	role: true,
	color: true,
	active: true,
	createdAt: true,
} as const;

const createSchema = z.object({
	name: z.string({ required_error: "Nome é obrigatório" }).trim().min(1, "Nome é obrigatório").max(80),
	email: z.string({ required_error: "E-mail é obrigatório" }).trim().toLowerCase().email("E-mail inválido"),
	password: z.string({ required_error: "Senha é obrigatória" }).min(8, "A senha deve ter pelo menos 8 caracteres"),
	role: z.enum(ROLES).default("EXECUTIVE"),
	color: colorSchema.default("#FFCC00"),
});

const updateSchema = z.object({
	name: z.string().trim().min(1, "Nome é obrigatório").max(80).optional(),
	email: z.string().trim().toLowerCase().email("E-mail inválido").optional(),
	password: z.string().min(8, "A senha deve ter pelo menos 8 caracteres").optional(),
	role: z.enum(ROLES).optional(),
	color: colorSchema.optional(),
	active: z.boolean().optional(),
});

usersRouter.get("/", async (req, res) => {
	const includeInactive = req.query.includeInactive === "true";
	const users = await prisma.user.findMany({
		where: includeInactive ? {} : { active: true },
		orderBy: { name: "asc" },
		select: userSelect,
	});
	const openByOwner = await prisma.deal.groupBy({
		by: ["ownerId"],
		where: { status: "OPEN" },
		_count: { _all: true },
		_sum: { amount: true },
	});
	return ok(
		res,
		users.map((u) => {
			const row = openByOwner.find((r) => r.ownerId === u.id);
			return { ...u, stats: { openDeals: row?._count._all ?? 0, openAmount: Number(row?._sum.amount ?? 0) } };
		}),
		users.length,
	);
});

usersRouter.post("/", requireManager, async (req, res) => {
	const { password, ...body } = parse(createSchema, req.body);
	if (body.role === "ADMIN" && req.user.role !== "ADMIN")
		throw new HttpError(403, "Somente administradores criam administradores");
	const user = await prisma.user.create({
		data: { ...body, passwordHash: await hashPassword(password), mustChangePassword: true },
		select: userSelect,
	});
	return ok(res, user, undefined, 201);
});

usersRouter.patch("/:id", requireManager, async (req, res) => {
	const { password, ...body } = parse(updateSchema, req.body);
	if (req.params.id === req.user.id && (body.active === false || (body.role && body.role !== req.user.role))) {
		throw new HttpError(400, "Você não pode desativar nem mudar o próprio perfil");
	}
	if (body.role === "ADMIN" && req.user.role !== "ADMIN")
		throw new HttpError(403, "Somente administradores criam administradores");
	const user = await prisma.user.update({
		where: { id: String(req.params.id) },
		data: { ...body, ...(password ? { passwordHash: await hashPassword(password), mustChangePassword: true } : {}) },
		select: userSelect,
	});
	return ok(res, user);
});
