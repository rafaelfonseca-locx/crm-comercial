import { Router } from "express";
import { HttpError, ok } from "../../lib/http.js";
import { isManager } from "../../middlewares/auth.js";
import { buildWeeklyReport, sendWeeklyReports } from "./weekly.js";

export const reportsRouter = Router();

reportsRouter.get("/weekly", async (req, res) => {
	const userId = req.query.userId && isManager(req.user) ? String(req.query.userId) : req.user.id;
	return ok(res, await buildWeeklyReport(userId));
});

reportsRouter.post("/weekly/send", async (req, res) => {
	if (req.user.role !== "ADMIN") throw new HttpError(403, "Só administradores podem disparar o relatório");
	return ok(res, await sendWeeklyReports());
});
