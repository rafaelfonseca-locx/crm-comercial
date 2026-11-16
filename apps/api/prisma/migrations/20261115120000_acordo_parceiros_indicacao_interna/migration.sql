-- CreateEnum
CREATE TYPE "PartnerAgreement" AS ENUM ('REFERRAL_ONLY', 'DISCOUNT', 'COMMISSION', 'DISCOUNT_AND_COMMISSION');

-- CreateEnum
CREATE TYPE "AmountType" AS ENUM ('PERCENT', 'FIXED');

-- CreateEnum
CREATE TYPE "CommissionType" AS ENUM ('PERCENT', 'FIXED', 'SUBSCRIPTION_DISCOUNT');

-- CreateEnum
CREATE TYPE "CommissionStatus" AS ENUM ('NOT_APPLICABLE', 'PENDING', 'PAID');

-- CreateTable
CREATE TABLE "InternalReferrer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "defaultOwnerId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InternalReferrer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InternalReferrer_name_key" ON "InternalReferrer"("name");

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "internalReferrerId" TEXT,
ADD COLUMN     "agreementType" "PartnerAgreement",
ADD COLUMN     "discountType" "AmountType",
ADD COLUMN     "discountValue" DECIMAL(12,2),
ADD COLUMN     "discountMonths" INTEGER,
ADD COLUMN     "commissionType" "CommissionType",
ADD COLUMN     "commissionValue" DECIMAL(12,2),
ADD COLUMN     "commissionMonths" INTEGER,
ADD COLUMN     "agreementNotes" TEXT,
ADD COLUMN     "referralDefaultOwnerId" TEXT,
ADD COLUMN     "referralDiscount" DECIMAL(12,2),
ADD COLUMN     "commissionAmount" DECIMAL(12,2),
ADD COLUMN     "commissionStatus" "CommissionStatus",
ADD COLUMN     "commissionPaidAt" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_internalReferrerId_fkey" FOREIGN KEY ("internalReferrerId") REFERENCES "InternalReferrer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_referralDefaultOwnerId_fkey" FOREIGN KEY ("referralDefaultOwnerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalReferrer" ADD CONSTRAINT "InternalReferrer_defaultOwnerId_fkey" FOREIGN KEY ("defaultOwnerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Parceiros já cadastrados: só indicação, até o acordo ser preenchido
UPDATE "Lead" SET "agreementType" = 'REFERRAL_ONLY' WHERE "kind" = 'PARTNER';

-- Indicação interna do Paulo (CEO): responsável padrão Douglas
INSERT INTO "InternalReferrer" ("id", "name", "defaultOwnerId", "updatedAt")
VALUES (
    'internal-referrer-paulo',
    'Paulo',
    (SELECT "id" FROM "User" WHERE "name" ILIKE 'Douglas%' ORDER BY "createdAt" LIMIT 1),
    CURRENT_TIMESTAMP
)
ON CONFLICT ("name") DO NOTHING;

-- Migração: a tag "indicacao-paulo" vira indicação interna do Paulo
UPDATE "Lead"
SET "internalReferrerId" = (SELECT "id" FROM "InternalReferrer" WHERE "name" = 'Paulo'),
    "tags" = array_remove("tags", 'indicacao-paulo')
WHERE 'indicacao-paulo' = ANY("tags");
