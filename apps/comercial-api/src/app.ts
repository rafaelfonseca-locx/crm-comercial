import path from "node:path";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { errorHandler, ok } from "./lib/http.js";
import { requireAuth } from "./middlewares/auth.js";
import { activitiesRouter } from "./modules/activities/activities.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { cadencesRouter } from "./modules/cadences/cadence.routes.js";
import { catalogRouter } from "./modules/catalog/catalog.routes.js";
import { companiesRouter, contactsRouter } from "./modules/companies/companies.routes.js";
import { contractsRouter } from "./modules/contracts/contracts.routes.js";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes.js";
import { dealsRouter } from "./modules/deals/deals.routes.js";
import { eventsRouter } from "./modules/events/events.routes.js";
import { goalsRouter } from "./modules/goals/goals.routes.js";
import { googlePublicRouter, googleRouter } from "./modules/google/google.routes.js";
import { inboundRouter } from "./modules/inbound/inbound.routes.js";
import { notificationsRouter } from "./modules/notifications/notifications.routes.js";
import { outreachRouter } from "./modules/outreach/outreach.routes.js";
import { partnersRouter } from "./modules/partners/partners.routes.js";
import { playbookRouter } from "./modules/playbook/playbook.routes.js";
import { portfolioRouter } from "./modules/portfolio/portfolio.routes.js";
import { proposalsRouter } from "./modules/proposals/proposals.routes.js";
import { prospectsRouter } from "./modules/prospects/prospects.routes.js";
import { rdPublicRouter, rdRouter } from "./modules/rdstation/rdstation.routes.js";
import { reportsRouter } from "./modules/reports/reports.routes.js";
import { settingsRouter } from "./modules/settings/settings.routes.js";
import { trialsRouter } from "./modules/trials/trials.routes.js";
import { usersRouter } from "./modules/users/users.routes.js";
import { viewsRouter } from "./modules/views/views.routes.js";

export function createApp() {
	const app = express();
	app.disable("x-powered-by");
	app.set("trust proxy", "loopback");
	app.use(helmet());
	app.use(cors({ origin: env.WEB_ORIGIN.split(",").map((o) => o.trim()), exposedHeaders: ["content-disposition"] }));
	app.use(express.json({ limit: "1mb" }));
	if (env.NODE_ENV !== "test") app.use(morgan("dev"));

	app.get("/api/health", (_req, res) => ok(res, { status: "ok", app: "comercial" }));
	app.use("/api/auth", authRouter);
	app.use("/api/integrations/google", googlePublicRouter);
	app.use("/api/integrations/google", googleRouter);
	app.use("/api/integrations/rd-station", rdPublicRouter);
	app.use("/api/integrations", inboundRouter);

	const protectedApi = express.Router();
	protectedApi.use(requireAuth);
	protectedApi.use("/users", usersRouter);
	protectedApi.use("/companies", companiesRouter);
	protectedApi.use("/contacts", contactsRouter);
	protectedApi.use("/catalog", catalogRouter);
	protectedApi.use("/deals", dealsRouter);
	protectedApi.use("/goals", goalsRouter);
	protectedApi.use("/dashboard", dashboardRouter);
	protectedApi.use("/notifications", notificationsRouter);
	protectedApi.use("/reports", reportsRouter);
	protectedApi.use("/settings", settingsRouter);
	protectedApi.use("/integrations/rd-station", rdRouter);
	protectedApi.use("/portfolio", portfolioRouter);
	protectedApi.use("/prospects", prospectsRouter);
	protectedApi.use("/views", viewsRouter);
	protectedApi.use("/events", eventsRouter);
	protectedApi.use("/partners", partnersRouter);
	protectedApi.use(activitiesRouter);
	protectedApi.use(contractsRouter);
	protectedApi.use(proposalsRouter);
	protectedApi.use(cadencesRouter);
	protectedApi.use(trialsRouter);
	protectedApi.use(playbookRouter);
	protectedApi.use(outreachRouter);
	app.use("/api", protectedApi);

	app.use("/api", (_req, res) => res.status(404).json({ success: false, message: "Rota não encontrada" }));
	if (env.WEB_DIST_DIR) {
		const webDir = path.resolve(env.WEB_DIST_DIR);
		app.use(express.static(webDir, { index: false }));
		app.use((req, res, next) => (req.method === "GET" ? res.sendFile(path.join(webDir, "index.html")) : next()));
	}
	app.use(errorHandler);
	return app;
}
