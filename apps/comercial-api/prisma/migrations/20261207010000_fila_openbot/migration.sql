-- Fila do OpenBot: número de envio fixo por contato e dados que voltam da fila
ALTER TABLE "Prospect" ADD COLUMN "whatsappSender" TEXT,
ADD COLUMN "whatsappResearch" TEXT,
ADD COLUMN "whatsappSentAt" TIMESTAMP(3),
ADD COLUMN "whatsappReminderAt" TIMESTAMP(3),
ADD COLUMN "whatsappPhoneState" JSONB;

CREATE INDEX "Prospect_whatsappSender_idx" ON "Prospect"("whatsappSender");
