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
				rdStatusField: z
					.string()
					.trim()
					.regex(/^cf_[a-z0-9_]+$/, "O campo do RD começa com cf_ e usa letras minúsculas, números e _"),
				rdSyncEnabled: z.boolean(),
				rdUpdateFunnel: z.boolean(),
				rdLeadConversions: z.array(z.string().trim().toLowerCase().min(1).max(120)).max(100),
				outreachBaseUrl: z.string().trim().url("Informe o endereço completo, com https://"),
				outreachSenders: z
					.array(
						z
							.string()
							.trim()
							.toUpperCase()
							.regex(/^[A-Z0-9]{1,3}$/, "Use letras curtas: A, B, C"),
					)
					.min(1, "Informe ao menos um número de envio")
					.max(10),
				outreachDailyCap: z.coerce.number().int().min(1).max(60),
				slaFirstContactHours: z.coerce.number().int().min(1).max(720),
				slaFirstMeetingDays: z.coerce.number().int().min(1).max(180),
			})
			.partial(),
		req.body,
	);
	return ok(res, await saveSettings(body));
});
