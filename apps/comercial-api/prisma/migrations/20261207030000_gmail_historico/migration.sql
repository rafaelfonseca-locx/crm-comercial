-- E-mails do Gmail no histórico do negócio: id da mensagem para não duplicar
ALTER TABLE "Activity" ADD COLUMN "gmailMessageId" TEXT;

CREATE UNIQUE INDEX "Activity_gmailMessageId_key" ON "Activity"("gmailMessageId");
