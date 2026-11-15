-- AlterEnum
ALTER TYPE "LeadStatus" ADD VALUE 'NURTURING';

-- CreateEnum
CREATE TYPE "LeadArrival" AS ENUM ('SITE_GOOGLE', 'INSTAGRAM', 'WORKSHOP', 'PARTNER_REFERRAL', 'INTERNAL_REFERRAL', 'EVENT', 'AI_CHAT', 'COLD_BASE', 'OTHER');

-- CreateTable
CREATE TABLE "Campaign" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Campaign_name_key" ON "Campaign"("name");

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "campaignId" INTEGER,
ADD COLUMN     "howArrived" "LeadArrival",
ADD COLUMN     "howArrivedDetail" TEXT,
ADD COLUMN     "lostDetail" TEXT,
ADD COLUMN     "requestedFeatures" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "resumeAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Lead_campaignId_idx" ON "Lead"("campaignId");

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;
