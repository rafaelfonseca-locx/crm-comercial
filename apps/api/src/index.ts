import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { syncAllGmail } from "./modules/google/gmail.sync.js";
import { syncPendingTranscripts } from "./modules/google/transcripts.js";
import { registerJob, startScheduler } from "./modules/notifications/scheduler.js";

registerJob({ name: "transcrições do Meet", everyMs: 10 * 60 * 1000, run: () => syncPendingTranscripts() });
registerJob({ name: "e-mails do Gmail", everyMs: 15 * 60 * 1000, run: () => syncAllGmail() });

createApp().listen(env.PORT, () => {
	startScheduler();
	console.info(`API do CRM LocX rodando em http://localhost:${env.PORT}`);
});
