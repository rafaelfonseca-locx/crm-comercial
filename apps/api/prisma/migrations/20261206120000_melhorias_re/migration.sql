-- Melhorias do RE: arquivar lead, previsão por mês, primeiro contato, cadência um toque por vez e propostas
-- CreateEnum
CREATE TYPE "ProposalStatus" AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'REJECTED');

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "archivedById" TEXT,
ADD COLUMN     "cadenceStep" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "expectedCloseChanges" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "expectedCloseMonth" DATE,
ADD COLUMN     "firstContactAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Proposal" (
    "id" SERIAL NOT NULL,
    "leadId" INTEGER NOT NULL,
    "plan" TEXT NOT NULL,
    "billingCycle" "BillingCycle" NOT NULL DEFAULT 'MONTHLY',
    "monthlyValue" DECIMAL(12,2) NOT NULL,
    "discountPct" DECIMAL(5,2),
    "status" "ProposalStatus" NOT NULL DEFAULT 'DRAFT',
    "validUntil" DATE,
    "notes" TEXT,
    "sentAt" TIMESTAMP(3),
    "decidedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Proposal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Proposal_leadId_createdAt_idx" ON "Proposal"("leadId", "createdAt");

-- CreateIndex
CREATE INDEX "Proposal_status_idx" ON "Proposal"("status");

-- CreateIndex
CREATE INDEX "Lead_archivedAt_idx" ON "Lead"("archivedAt");

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_archivedById_fkey" FOREIGN KEY ("archivedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proposal" ADD CONSTRAINT "Proposal_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proposal" ADD CONSTRAINT "Proposal_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Primeiro contato dos leads que já existem: a ligação, e-mail ou WhatsApp mais antigo registrado por alguém do time
-- (ou a primeira reunião concluída)
UPDATE "Lead" l SET "firstContactAt" = a.first_at
FROM (
    SELECT "leadId", MIN(COALESCE("completedAt", "createdAt")) AS first_at
    FROM "Activity"
    WHERE "authorId" IS NOT NULL
      AND ("type" IN ('CALL', 'EMAIL', 'WHATSAPP') OR ("type" = 'MEETING' AND "completedAt" IS NOT NULL))
    GROUP BY "leadId"
) a
WHERE a."leadId" = l."id";

-- Cadências em andamento: toques já concluídos
UPDATE "Lead" l SET "cadenceStep" = a.done
FROM (
    SELECT "leadId", COUNT(*)::INTEGER AS done
    FROM "Activity"
    WHERE "cadenceDay" IS NOT NULL AND "completedAt" IS NOT NULL
    GROUP BY "leadId"
) a
WHERE a."leadId" = l."id" AND l."cadenceStartedAt" IS NOT NULL;
