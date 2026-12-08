import { Router } from "express";
import { z } from "zod";
import { ok, parse } from "../../lib/http.js";
import {
	cadenceSummary,
	cancelCadence,
	postponeTouch,
	respondCadence,
	resumeCadence,
	skipTouch,
	startCadence,
	touchMessage,
} from "./cadence.service.js";

export const cadencesRouter = Router();

const text = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.nullish()
		.transform((v) => v || null);

cadencesRouter.get("/deals/:id/cadences", async (req, res) => ok(res, await cadenceSummary(Number(req.params.id))));

/** Inicia (ou troca, se já houver uma ativa) a cadência do negócio. */
cadencesRouter.post("/deals/:id/cadences", async (req, res) => {
	const body = parse(z.object({ key: z.string().min(1), reason: text(500) }), req.body);
	return ok(res, await startCadence(Number(req.params.id), body.key, req.user, body.reason), undefined, 201);
});

cadencesRouter.get("/cadences/:id/message", async (req, res) => ok(res, await touchMessage(req.params.id)));

cadencesRouter.post("/cadences/:id/skip", async (req, res) => {
	await skipTouch(req.params.id, req.user);
	return ok(res, { ok: true });
});

cadencesRouter.post("/cadences/:id/postpone", async (req, res) => {
	const { dueAt } = parse(z.object({ dueAt: z.coerce.date({ required_error: "Escolha a nova data" }) }), req.body);
	return ok(res, await postponeTouch(req.params.id, dueAt));
});

/** Volta a cadência pausada por um contato direto do vendedor. */
cadencesRouter.post("/cadences/:id/resume", async (req, res) => ok(res, await resumeCadence(req.params.id, req.user)));

cadencesRouter.post("/cadences/:id/respond", async (req, res) => {
	const body = parse(
		z.object({
			note: text(2000),
			nextStep: z.object(
				{
					title: z.string().trim().min(1, "Descreva o próximo passo").max(200),
					dueAt: z.coerce.date({ required_error: "Escolha a data do próximo passo" }),
					type: z.enum(["TASK", "CALL", "MEETING", "FOLLOW_UP", "EMAIL", "WHATSAPP"]).default("TASK"),
				},
				{ required_error: "Registre o próximo passo" },
			),
		}),
		req.body,
	);
	await respondCadence(req.params.id, body, req.user);
	return ok(res, { ok: true });
});

cadencesRouter.post("/cadences/:id/cancel", async (req, res) => {
	const { reason } = parse(z.object({ reason: text(500) }), req.body ?? {});
	return ok(res, await cancelCadence(req.params.id, req.user, reason));
});
