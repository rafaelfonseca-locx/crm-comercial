import { Prisma } from "@prisma/client";
import { Router } from "express";
import type { AuthUser } from "../../lib/auth.js";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { isManager } from "../../middlewares/auth.js";
import { fillTemplate } from "./playbook.logic.js";
import {
	cadenceUpdateSchema,
	leadChecklistSchema,
	leadObjectionSchema,
	objectionSchema,
	scriptUpdateSchema,
} from "./playbook.schemas.js";
import { ensurePlaybookSeeded, leadPlaybook, leadTemplateVars, parseItems, parseSteps } from "./playbook.service.js";

/** Playbook comercial: todos consultam e usam no lead; só a gestão edita. */
export const playbookRouter = Router();

function assertManager(user: AuthUser) {
	if (!isManager(user)) throw new HttpError(403, "Você não tem permissão para realizar esta ação.");
}

function idParam(value: string | undefined, label: string) {
	const id = Number(value);
	if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, `Id de ${label} inválido`);
	return id;
}

async function save<T>(action: () => Promise<T>, label: string) {
	try {
		return await action();
	} catch (error) {
		if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
			throw new HttpError(404, `${label} não encontrada`);
		}
		throw error;
	}
}

playbookRouter.get("/", async (_req, res) => {
	await ensurePlaybookSeeded();
	const [cadences, scripts, objections, uses] = await Promise.all([
		prisma.playbookCadence.findMany({ orderBy: { position: "asc" } }),
		prisma.playbookScript.findMany({ orderBy: { id: "asc" } }),
		prisma.playbookObjection.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }] }),
		prisma.leadObjection.groupBy({ by: ["objectionId"], _count: { _all: true } }),
	]);
	const counts = new Map(uses.map((u) => [u.objectionId, u._count._all]));
	return ok(res, {
		cadences: cadences.map((c) => ({ ...c, steps: parseSteps(c.steps) })),
		scripts: scripts.map((s) => ({ ...s, items: parseItems(s.items) })),
		objections: objections.map((o) => ({ ...o, uses: counts.get(o.id) ?? 0 })),
	});
});

playbookRouter.patch("/cadences/:id", async (req, res) => {
	assertManager(req.user);
	const id = idParam(req.params.id, "cadência");
	const body = parse(cadenceUpdateSchema, req.body);
	const cadence = await save(() => prisma.playbookCadence.update({ where: { id }, data: body }), "Cadência");
	return ok(res, { ...cadence, steps: parseSteps(cadence.steps) });
});

playbookRouter.patch("/scripts/:id", async (req, res) => {
	assertManager(req.user);
	const id = idParam(req.params.id, "roteiro");
	const body = parse(scriptUpdateSchema, req.body);
	const script = await save(() => prisma.playbookScript.update({ where: { id }, data: body }), "Roteiro");
	return ok(res, { ...script, items: parseItems(script.items) });
});

playbookRouter.post("/objections", async (req, res) => {
	assertManager(req.user);
	const body = parse(objectionSchema, req.body);
	const last = await prisma.playbookObjection.aggregate({ _max: { position: true } });
	const objection = await prisma.playbookObjection.create({
		data: { ...body, position: (last._max.position ?? 0) + 1 },
	});
	return ok(res, { ...objection, uses: 0 }, undefined, 201);
});

playbookRouter.patch("/objections/:id", async (req, res) => {
	assertManager(req.user);
	const id = idParam(req.params.id, "objeção");
	const body = parse(objectionSchema.partial(), req.body);
	const objection = await save(() => prisma.playbookObjection.update({ where: { id }, data: body }), "Objeção");
	return ok(res, objection);
});

// O histórico nos leads é mantido (a referência fica vazia e o título continua registrado)
playbookRouter.delete("/objections/:id", async (req, res) => {
	assertManager(req.user);
	const id = idParam(req.params.id, "objeção");
	await save(() => prisma.playbookObjection.delete({ where: { id } }), "Objeção");
	return ok(res, { id });
});

// Painel "Próximo passo" do lead
playbookRouter.get("/leads/:leadId", async (req, res) => {
	const leadId = idParam(req.params.leadId, "lead");
	return ok(res, await leadPlaybook(leadId, req.user));
});

// Marca ou desmarca um item do roteiro da etapa
playbookRouter.post("/leads/:leadId/checklist", async (req, res) => {
	const leadId = idParam(req.params.leadId, "lead");
	const { itemId, done } = parse(leadChecklistSchema, req.body);
	const lead = await prisma.lead.findUnique({ where: { id: leadId }, select: { playbookChecks: true } });
	if (!lead) throw notFound("Lead");
	const checks = new Set(lead.playbookChecks);
	if (done) checks.add(itemId);
	else checks.delete(itemId);
	await prisma.lead.update({ where: { id: leadId }, data: { playbookChecks: [...checks] } });
	return ok(res, { checked: [...checks] });
});

// "O cliente disse…": registra a objeção no lead (e a funcionalidade pedida, quando houver)
playbookRouter.post("/leads/:leadId/objections", async (req, res) => {
	const leadId = idParam(req.params.leadId, "lead");
	const { objectionId } = parse(leadObjectionSchema, req.body);
	const [lead, objection] = await Promise.all([
		prisma.lead.findUnique({ where: { id: leadId }, select: { stage: true, requestedFeatures: true } }),
		prisma.playbookObjection.findUnique({ where: { id: objectionId } }),
	]);
	if (!lead) throw notFound("Lead");
	if (!objection) throw new HttpError(404, "Objeção não encontrada");
	const addFeature = objection.feature && !lead.requestedFeatures.includes(objection.feature);
	await prisma.$transaction([
		prisma.leadObjection.create({
			data: { leadId, objectionId, title: objection.title, stage: lead.stage, userId: req.user.id },
		}),
		prisma.activity.create({
			data: { leadId, type: "SYSTEM", title: `Objeção registrada: ${objection.title}`, authorId: req.user.id },
		}),
		...(addFeature
			? [
					prisma.lead.update({
						where: { id: leadId },
						data: { requestedFeatures: { push: objection.feature as string } },
					}),
				]
			: []),
	]);
	return ok(res, { objectionId, title: objection.title }, undefined, 201);
});

// "Feito": conclui o toque pendente da cadência e registra a atividade (WhatsApp, ligação ou e-mail)
playbookRouter.post("/leads/:leadId/cadence/done", async (req, res) => {
	const leadId = idParam(req.params.leadId, "lead");
	const lead = await prisma.lead.findUnique({ where: { id: leadId }, select: { cadenceStartedAt: true } });
	if (!lead) throw notFound("Lead");
	if (!lead.cadenceStartedAt) throw new HttpError(400, "Este lead não está em cadência");
	const task = await prisma.activity.findFirst({
		where: { leadId, cadenceDay: { not: null }, completedAt: null },
		orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
	});
	if (!task) throw new HttpError(400, "Não há toque pendente nesta cadência");
	const meta = (task.metadata ?? {}) as { channel?: string; template?: string };
	const vars = await leadTemplateVars(prisma, leadId, req.user.name);
	const type = meta.channel === "CALL" || meta.channel === "EMAIL" ? meta.channel : "WHATSAPP";
	const now = new Date();
	await prisma.$transaction([
		prisma.activity.update({ where: { id: task.id }, data: { completedAt: now } }),
		prisma.activity.create({
			data: {
				leadId,
				type,
				title: task.title,
				body: meta.template ? fillTemplate(meta.template, vars) : task.body,
				completedAt: now,
				authorId: req.user.id,
			},
		}),
	]);
	return ok(res, { activityId: task.id });
});
