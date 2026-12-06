-- CreateEnum
CREATE TYPE "WhatsappConsent" AS ENUM ('PENDING', 'OPTED_IN', 'OPTED_OUT', 'WRONG_NUMBER');

-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "aiResearch" TEXT,
ADD COLUMN     "aiResearchAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Contact" ADD COLUMN     "dataOrigin" TEXT,
ADD COLUMN     "phone2" TEXT,
ADD COLUMN     "phone3" TEXT,
ADD COLUMN     "whatsappConsent" "WhatsappConsent" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "whatsappConsentAt" TIMESTAMP(3),
ADD COLUMN     "whatsappConsentText" TEXT;

-- AlterTable
ALTER TABLE "Deal" ADD COLUMN     "aiMessage" TEXT,
ADD COLUMN     "aiMessageAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Prospect" ADD COLUMN     "aiMessage" TEXT,
ADD COLUMN     "aiMessageAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "LeadTouch" (
    "id" TEXT NOT NULL,
    "companyId" INTEGER NOT NULL,
    "dealId" INTEGER,
    "prospectId" INTEGER,
    "source" TEXT,
    "medium" TEXT,
    "campaign" TEXT,
    "content" TEXT,
    "term" TEXT,
    "page" TEXT,
    "conversion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadTouch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntegrationLog" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "dealId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntegrationLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeadTouch_dealId_createdAt_idx" ON "LeadTouch"("dealId", "createdAt");

-- CreateIndex
CREATE INDEX "LeadTouch_prospectId_createdAt_idx" ON "LeadTouch"("prospectId", "createdAt");

-- CreateIndex
CREATE INDEX "LeadTouch_companyId_idx" ON "LeadTouch"("companyId");

-- CreateIndex
CREATE INDEX "IntegrationLog_source_createdAt_idx" ON "IntegrationLog"("source", "createdAt");

-- AddForeignKey
ALTER TABLE "LeadTouch" ADD CONSTRAINT "LeadTouch_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadTouch" ADD CONSTRAINT "LeadTouch_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadTouch" ADD CONSTRAINT "LeadTouch_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "Prospect"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntegrationLog" ADD CONSTRAINT "IntegrationLog_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

