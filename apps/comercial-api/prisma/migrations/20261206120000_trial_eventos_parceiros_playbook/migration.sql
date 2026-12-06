-- CreateEnum
CREATE TYPE "TrialStatus" AS ENUM ('ACTIVE', 'CONVERTED', 'NOT_CONVERTED', 'CANCELED');

-- CreateEnum
CREATE TYPE "PartnerKind" AS ENUM ('INDICATOR', 'RESELLER', 'ALLIANCE', 'OTHER');

-- CreateEnum
CREATE TYPE "CommissionStatus" AS ENUM ('PENDING', 'APPROVED', 'PAID', 'CANCELED');

-- CreateEnum
CREATE TYPE "PlaybookKind" AS ENUM ('SCRIPT', 'OBJECTION', 'TIP', 'CHECKLIST');

-- CreateEnum
CREATE TYPE "CadenceStatus" AS ENUM ('ACTIVE', 'RESPONDED', 'DONE', 'SWITCHED', 'CANCELED');

-- AlterTable
ALTER TABLE "Activity" ADD COLUMN     "cadenceId" TEXT,
ADD COLUMN     "cadenceStep" INTEGER;

-- AlterTable
ALTER TABLE "Deal" ADD COLUMN     "commissionPercent" DECIMAL(5,2),
ADD COLUMN     "eventId" INTEGER,
ADD COLUMN     "partnerId" INTEGER;

-- AlterTable
ALTER TABLE "Prospect" ADD COLUMN     "eventId" INTEGER;

-- AlterTable
ALTER TABLE "Service" ADD COLUMN     "proposalTemplate" TEXT;

-- CreateTable
CREATE TABLE "DealTrial" (
    "id" SERIAL NOT NULL,
    "dealId" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" "TrialStatus" NOT NULL DEFAULT 'ACTIVE',
    "accessed" BOOLEAN NOT NULL DEFAULT false,
    "accessedAt" TIMESTAMP(3),
    "usersCount" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DealTrial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Event" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "state" TEXT,
    "city" TEXT,
    "kind" TEXT,
    "segment" TEXT,
    "site" TEXT,
    "ticketInfo" TEXT,
    "schedule" TEXT,
    "team" TEXT,
    "attending" BOOLEAN NOT NULL DEFAULT false,
    "ticketCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "travelCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "hotelCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "otherCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "importRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Partner" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "PartnerKind" NOT NULL DEFAULT 'INDICATOR',
    "document" TEXT,
    "contactName" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "commissionPercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Partner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Commission" (
    "id" SERIAL NOT NULL,
    "partnerId" INTEGER NOT NULL,
    "dealId" INTEGER NOT NULL,
    "baseAmount" DECIMAL(14,2) NOT NULL,
    "percent" DECIMAL(5,2) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "status" "CommissionStatus" NOT NULL DEFAULT 'PENDING',
    "dueAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Commission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlaybookItem" (
    "id" SERIAL NOT NULL,
    "kind" "PlaybookKind" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "serviceId" INTEGER,
    "line" TEXT,
    "stage" "DealStage",
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlaybookItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DealObjection" (
    "id" TEXT NOT NULL,
    "dealId" INTEGER NOT NULL,
    "playbookItemId" INTEGER,
    "text" TEXT NOT NULL,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DealObjection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DealCadence" (
    "id" TEXT NOT NULL,
    "dealId" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "status" "CadenceStatus" NOT NULL DEFAULT 'ACTIVE',
    "doneSteps" INTEGER NOT NULL DEFAULT 0,
    "totalSteps" INTEGER NOT NULL,
    "startedById" TEXT,
    "endedReason" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "DealCadence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DealTrial_dealId_key" ON "DealTrial"("dealId");

-- CreateIndex
CREATE INDEX "DealTrial_status_endsAt_idx" ON "DealTrial"("status", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "Event_importRef_key" ON "Event"("importRef");

-- CreateIndex
CREATE INDEX "Event_startsAt_idx" ON "Event"("startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "Commission_dealId_key" ON "Commission"("dealId");

-- CreateIndex
CREATE INDEX "Commission_status_idx" ON "Commission"("status");

-- CreateIndex
CREATE INDEX "PlaybookItem_kind_active_idx" ON "PlaybookItem"("kind", "active");

-- CreateIndex
CREATE INDEX "DealObjection_dealId_idx" ON "DealObjection"("dealId");

-- CreateIndex
CREATE INDEX "DealObjection_playbookItemId_idx" ON "DealObjection"("playbookItemId");

-- CreateIndex
CREATE INDEX "DealCadence_dealId_status_idx" ON "DealCadence"("dealId", "status");

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "Partner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_cadenceId_fkey" FOREIGN KEY ("cadenceId") REFERENCES "DealCadence"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prospect" ADD CONSTRAINT "Prospect_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealTrial" ADD CONSTRAINT "DealTrial_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Commission" ADD CONSTRAINT "Commission_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "Partner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Commission" ADD CONSTRAINT "Commission_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaybookItem" ADD CONSTRAINT "PlaybookItem_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealObjection" ADD CONSTRAINT "DealObjection_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealObjection" ADD CONSTRAINT "DealObjection_playbookItemId_fkey" FOREIGN KEY ("playbookItemId") REFERENCES "PlaybookItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealObjection" ADD CONSTRAINT "DealObjection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealCadence" ADD CONSTRAINT "DealCadence_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealCadence" ADD CONSTRAINT "DealCadence_startedById_fkey" FOREIGN KEY ("startedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

