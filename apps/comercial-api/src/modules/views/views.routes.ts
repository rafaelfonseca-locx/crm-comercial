import { Router } from "express";
import { z } from "zod";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { isManager } from "../../middlewares/auth.js";
import { SUBJECT_OPTIONS, runView, viewConfigSchema } from "./views.engine.js";

export const viewsRouter = Router();

viewsRouter.get("/options", (_req, res) => ok(res, SUBJECT_OPTIONS));

viewsRouter.post("/run", async (req, res) => {
	const { config, drillKey, drillSeries, drillLimit } = parse(
		z.object({
			config: viewConfigSchema,
			drillKey: z.string().optional(),
			drillSeries: z.string().optional(),
			// Exportação dos registros pede mais linhas que o detalhe na tela
			drillLimit: z.number().int().min(1).max(5000).optional(),
		}),
		req.body,
	);
	return ok(res, await runView(config, req.user, drillKey, drillSeries, drillLimit));
});

/** Minhas visões, as compartilhadas pela equipe e as publicadas como padrão. */
viewsRouter.get("/", async (req, res) => {
	const views = await prisma.savedView.findMany({
		where: { OR: [{ ownerId: req.user.id }, { shared: true }, { pinned: true }] },
		include: { owner: { select: { id: true, name: true, color: true } } },
		orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }],
	});
	return ok(res, views);
});

const saveSchema = z.object({
	name: z.string().trim().min(1, "Dê um nome à visão").max(80),
	shared: z.boolean().default(false),
	pinned: z.boolean().default(false),
	config: viewConfigSchema,
});

viewsRouter.post("/", async (req, res) => {
	const body = parse(saveSchema, req.body);
	if (body.pinned && !isManager(req.user)) throw new HttpError(403, "Só gestores e diretoria publicam visões padrão");
	const view = await prisma.savedView.create({ data: { ...body, ownerId: req.user.id } });
	return ok(res, view, undefined, 201);
});

viewsRouter.put("/:id", async (req, res) => {
	const body = parse(saveSchema, req.body);
	const view = await prisma.savedView.findUnique({ where: { id: req.params.id } });
	if (!view) throw notFound("Visão");
	if (view.ownerId !== req.user.id && !isManager(req.user)) throw new HttpError(403, "Só quem criou pode alterar");
	if (body.pinned && !isManager(req.user)) throw new HttpError(403, "Só gestores e diretoria publicam visões padrão");
	return ok(res, await prisma.savedView.update({ where: { id: view.id }, data: body }));
});

viewsRouter.delete("/:id", async (req, res) => {
	const view = await prisma.savedView.findUnique({ where: { id: req.params.id } });
	if (!view) throw notFound("Visão");
	if (view.ownerId !== req.user.id && !isManager(req.user)) throw new HttpError(403, "Só quem criou pode excluir");
	await prisma.savedView.delete({ where: { id: view.id } });
	return ok(res, { id: view.id });
});
