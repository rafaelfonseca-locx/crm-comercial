-- CreateEnum
CREATE TYPE "CustomerHealth" AS ENUM ('HEALTHY', 'ADEQUATE_USE', 'ATTENTION', 'AT_RISK', 'CANCELED');

-- CreateEnum
CREATE TYPE "ProspectStatus" AS ENUM ('NEW', 'CONTACTING', 'QUALIFIED', 'HANDED_OFF', 'DISCARDED');

-- CreateEnum
CREATE TYPE "AttemptChannel" AS ENUM ('CALL', 'WHATSAPP', 'EMAIL', 'LINKEDIN', 'VISIT', 'EVENT', 'OTHER');

-- CreateEnum
CREATE TYPE "AttemptOutcome" AS ENUM ('NO_ANSWER', 'CALL_BACK', 'INTERESTED', 'NOT_INTERESTED', 'WRONG_CONTACT', 'MEETING_SET');

-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "customerSince" TIMESTAMP(3),
ADD COLUMN     "health" "CustomerHealth",
ADD COLUMN     "healthAction" TEXT,
ADD COLUMN     "healthUpdatedAt" TIMESTAMP(3),
ADD COLUMN     "nextStep" TEXT,
ADD COLUMN     "nextStepAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "CompanyHealthEvent" (
    "id" TEXT NOT NULL,
    "companyId" INTEGER NOT NULL,
    "health" "CustomerHealth" NOT NULL,
    "action" TEXT,
    "nextStep" TEXT,
    "note" TEXT,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyHealthEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Prospect" (
    "id" SERIAL NOT NULL,
    "companyId" INTEGER NOT NULL,
    "contactId" INTEGER,
    "ownerId" TEXT,
    "executiveId" TEXT,
    "serviceId" INTEGER,
    "category" TEXT,
    "source" TEXT,
    "status" "ProspectStatus" NOT NULL DEFAULT 'NEW',
    "notes" TEXT,
    "lastAttemptAt" TIMESTAMP(3),
    "nextAttemptAt" TIMESTAMP(3),
    "handedOffAt" TIMESTAMP(3),
    "discardReason" TEXT,
    "dealId" INTEGER,
    "importRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Prospect_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProspectAttempt" (
    "id" TEXT NOT NULL,
    "prospectId" INTEGER NOT NULL,
    "channel" "AttemptChannel" NOT NULL,
    "outcome" "AttemptOutcome" NOT NULL,
    "note" TEXT,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProspectAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DealForecastChange" (
    "id" TEXT NOT NULL,
    "dealId" INTEGER NOT NULL,
    "fromMonth" DATE,
    "toMonth" DATE,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DealForecastChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavedView" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "shared" BOOLEAN NOT NULL DEFAULT false,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "config" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SavedView_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CompanyHealthEvent_companyId_createdAt_idx" ON "CompanyHealthEvent"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Prospect_dealId_key" ON "Prospect"("dealId");

-- CreateIndex
CREATE UNIQUE INDEX "Prospect_importRef_key" ON "Prospect"("importRef");

-- CreateIndex
CREATE INDEX "Prospect_status_ownerId_idx" ON "Prospect"("status", "ownerId");

-- CreateIndex
CREATE INDEX "Prospect_category_idx" ON "Prospect"("category");

-- CreateIndex
CREATE INDEX "ProspectAttempt_prospectId_createdAt_idx" ON "ProspectAttempt"("prospectId", "createdAt");

-- CreateIndex
CREATE INDEX "DealForecastChange_dealId_idx" ON "DealForecastChange"("dealId");

-- CreateIndex
CREATE INDEX "DealForecastChange_createdAt_idx" ON "DealForecastChange"("createdAt");

-- CreateIndex
CREATE INDEX "SavedView_ownerId_idx" ON "SavedView"("ownerId");

-- AddForeignKey
ALTER TABLE "CompanyHealthEvent" ADD CONSTRAINT "CompanyHealthEvent_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyHealthEvent" ADD CONSTRAINT "CompanyHealthEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prospect" ADD CONSTRAINT "Prospect_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prospect" ADD CONSTRAINT "Prospect_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prospect" ADD CONSTRAINT "Prospect_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prospect" ADD CONSTRAINT "Prospect_executiveId_fkey" FOREIGN KEY ("executiveId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prospect" ADD CONSTRAINT "Prospect_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prospect" ADD CONSTRAINT "Prospect_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProspectAttempt" ADD CONSTRAINT "ProspectAttempt_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "Prospect"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProspectAttempt" ADD CONSTRAINT "ProspectAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealForecastChange" ADD CONSTRAINT "DealForecastChange_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealForecastChange" ADD CONSTRAINT "DealForecastChange_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedView" ADD CONSTRAINT "SavedView_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Carteira: empresas que já têm negócio ganho viram clientes desde o primeiro ganho
UPDATE "Company" c
SET "customerSince" = w.first_won
FROM (
  SELECT "companyId", MIN(COALESCE("wonAt", "updatedAt")) AS first_won
  FROM "Deal" WHERE "status" = 'WON' GROUP BY "companyId"
) w
WHERE c."id" = w."companyId" AND c."customerSince" IS NULL;
