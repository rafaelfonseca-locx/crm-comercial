import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { notifyProposalsWithoutResponse, notifyStalledContracts } from "./modules/contracts/contracts.jobs.js";
import { syncAllGmail } from "./modules/google/gmail.sync.js";
import { syncPendingTranscripts } from "./modules/google/transcripts.js";
import { registerJob, startScheduler } from "./modules/notifications/scheduler.js";
import { dateTriggersJob } from "./modules/portfolio/portfolio.jobs.js";
import { weeklyReportJob } from "./modules/reports/weekly.js";
import { trialRemindersJob } from "./modules/trials/trials.routes.js";

const MINUTE = 60 * 1000;

registerJob({ name: "transcrições do Meet", everyMs: 10 * MINUTE, run: () => syncPendingTranscripts() });
registerJob({ name: "e-mails do Gmail", everyMs: 15 * 60 * 1000, run: () => syncAllGmail() });
registerJob({ name: "contratos parados", everyMs: 60 * MINUTE, run: () => notifyStalledContracts() });
registerJob({ name: "propostas sem resposta", everyMs: 60 * MINUTE, run: () => notifyProposalsWithoutResponse() });
registerJob({ name: "aniversários e próximos passos", everyMs: 30 * MINUTE, run: () => dateTriggersJob() });
registerJob({ name: "trials", everyMs: 30 * MINUTE, run: () => trialRemindersJob() });
registerJob({ name: "relatório semanal", everyMs: MINUTE, run: () => weeklyReportJob() });

createApp().listen(env.PORT, () => {
	startScheduler();
	console.info(`API do CRM Comercial LocX rodando em http://localhost:${env.PORT}`);
});
