import { Router } from "express";
import { z } from "zod";
import { ok, parse } from "../../lib/http.js";
import { getSettings, saveSettings } from "../../lib/settings.js";
import { requireManager } from "../../middlewares/auth.js";

export const settingsRouter = Router();

settingsRouter.get("/", async (_req, res) => ok(res, await getSettings()));

settingsRouter.put("/", requireManager, async (req, res) => {
	const body = parse(
		z
			.object({
				legalEmails: z.array(z.string().trim().email("E-mail do jurídico inválido")).max(10),
				contractAttentionDays: z.coerce.number().int().min(1).max(90),
				contractLateDays: z.coerce.number().int().min(1).max(180),
				proposalNoResponseDays: z.coerce.number().int().min(1).max(60),
				weeklyReportEnabled: z.boolean(),
			})
			.partial(),
		req.body,
	);
	return ok(res, await saveSettings(body));
});
