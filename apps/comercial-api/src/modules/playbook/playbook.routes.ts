import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "../../lib/db.js";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { isManager, requireManager } from "../../middlewares/auth.js";

/** Playbook por serviço/linha e etapa, e objeções registradas nos negócios (T33). */
export const playbookRouter = Router();

const STAGES = ["NEW_LEAD", "PRE_SERVICE", "PRESENTATION", "PROPOSAL", "CONTRACT"] as const;
const KINDS = ["SCRIPT", "OBJECTION", "TIP", "CHECKLIST", "MATERIAL"] as const;

const itemSchema = z.object({
	kind: z.enum(KINDS),
	title: z.string().trim().min(1, "Dê um título").max(200),
	body: z.string().trim().min(1, "Escreva o conteúdo").max(8000),
	serviceId: z.coerce.number().int().positive().nullish(),
	line: z
		.string()
		.trim()
		.max(80)
		.nullish()
		.transform((v) => v || null),
	stage: z.enum(STAGES).nullish(),
	/** Material de apoio: link do arquivo (Drive, site, PDF) */
	url: z
		.string()
		.trim()
		.url("Link inválido (use o endereço completo, com https://)")
		.max(1000)
		.nullish()
		.or(z.literal(""))
		.transform((v) => v || null),
	sortOrder: z.coerce.number().int().default(0),
	active: z.boolean().default(true),
});

playbookRouter.get("/playbook", async (req, res) => {
	const where: Prisma.PlaybookItemWhereInput = req.query.all === "true" ? {} : { active: true };
	const items = await prisma.playbookItem.findMany({
		where,
		orderBy: [{ kind: "asc" }, { sortOrder: "asc" }, { title: "asc" }],
		include: { service: { select: { id: true, name: true } }, _count: { select: { objections: true } } },
	});
	return ok(res, items);
});

/** O que vale para este negócio: serviço/linha dele (ou geral) e a etapa atual (ou qualquer etapa). */
playbookRouter.get("/deals/:id/playbook", async (req, res) => {
	const dealId = Number(req.params.id);
	const deal = await prisma.deal.findUnique({
		where: { id: dealId },
		select: { stage: true, serviceId: true, service: { select: { line: true } } },
	});
	if (!deal) throw notFound("Negócio");
	const [items, objections] = await Promise.all([
		prisma.playbookItem.findMany({
			where: {
				active: true,
				AND: [
					{ OR: [{ serviceId: null }, { serviceId: deal.serviceId }] },
					{ OR: [{ line: null }, { line: deal.service.line }] },
				],
			},
			orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
		}),
		prisma.dealObjection.findMany({
			where: { dealId },
			orderBy: { createdAt: "desc" },
			include: { user: { select: { id: true, name: true } }, playbookItem: { select: { id: true, title: true } } },
		}),
	]);
	const forStage = items.filter(
		(i) => i.kind !== "OBJECTION" && i.kind !== "MATERIAL" && (!i.stage || i.stage === deal.stage),
	);
	return ok(res, {
		stage: deal.stage,
		guides: forStage,
		materials: items.filter((i) => i.kind === "MATERIAL"),
		objections: items.filter((i) => i.kind === "OBJECTION"),
		registered: objections,
	});
});

playbookRouter.post("/playbook", requireManager, async (req, res) => {
	return ok(res, await prisma.playbookItem.create({ data: parse(itemSchema, req.body) }), undefined, 201);
});

playbookRouter.put("/playbook/:id", requireManager, async (req, res) => {
	return ok(
		res,
		await prisma.playbookItem.update({ where: { id: Number(req.params.id) }, data: parse(itemSchema, req.body) }),
	);
});

playbookRouter.delete("/playbook/:id", requireManager, async (req, res) => {
	await prisma.playbookItem.delete({ where: { id: Number(req.params.id) } });
	return ok(res, { ok: true });
});

playbookRouter.post("/deals/:id/objections", async (req, res) => {
	const body = parse(
		z.object({
			playbookItemId: z.coerce.number().int().positive().nullish(),
			text: z
				.string()
				.trim()
				.max(500)
				.nullish()
				.transform((v) => v || null),
		}),
		req.body,
	);
	let text = body.text;
	if (body.playbookItemId) {
		const item = await prisma.playbookItem.findUnique({ where: { id: body.playbookItemId } });
		if (!item) throw notFound("Objeção");
		text = text ?? item.title;
	}
	if (!text) throw new HttpError(400, "Escolha ou descreva a objeção");
	const objection = await prisma.dealObjection.create({
		data: { dealId: Number(req.params.id), playbookItemId: body.playbookItemId ?? null, text, userId: req.user.id },
	});
	return ok(res, objection, undefined, 201);
});

playbookRouter.patch("/objections/:id", async (req, res) => {
	const { resolved } = parse(z.object({ resolved: z.boolean() }), req.body);
	return ok(res, await prisma.dealObjection.update({ where: { id: req.params.id }, data: { resolved } }));
});

playbookRouter.delete("/objections/:id", async (req, res) => {
	const objection = await prisma.dealObjection.findUnique({ where: { id: req.params.id } });
	if (!objection) throw notFound("Objeção");
	if (objection.userId !== req.user.id && !isManager(req.user))
		throw new HttpError(403, "Só quem registrou ou a gestão pode excluir");
	await prisma.dealObjection.delete({ where: { id: objection.id } });
	return ok(res, { ok: true });
});

/** Ranking das objeções mais ouvidas no período (painel do gestor). */
export async function objectionRanking(since: Date, ownerId?: string) {
	const rows = await prisma.dealObjection.findMany({
		where: { createdAt: { gte: since }, ...(ownerId ? { deal: { ownerId } } : {}) },
		select: {
			text: true,
			resolved: true,
			playbookItem: { select: { title: true } },
			deal: { select: { status: true } },
		},
	});
	const map = new Map<string, { label: string; count: number; resolved: number; lost: number }>();
	for (const row of rows) {
		const label = row.playbookItem?.title ?? row.text;
		const key = label.toLowerCase().trim();
		const entry = map.get(key) ?? { label, count: 0, resolved: 0, lost: 0 };
		entry.count++;
		if (row.resolved) entry.resolved++;
		if (row.deal.status === "DECLINED") entry.lost++;
		map.set(key, entry);
	}
	return [...map.values()].sort((a, b) => b.count - a.count).slice(0, 10);
}
