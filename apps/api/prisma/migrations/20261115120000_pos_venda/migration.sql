-- CreateEnum
CREATE TYPE "CustomerHealth" AS ENUM ('HEALTHY', 'ATTENTION', 'AT_RISK', 'CHURNED');

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "health" "CustomerHealth",
ADD COLUMN     "healthUpdatedAt" TIMESTAMP(3),
ADD COLUMN     "churnReason" TEXT,
ADD COLUMN     "churnDetail" TEXT,
ADD COLUMN     "churnedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Lead_health_idx" ON "Lead"("health");

-- Clientes já ganhos entram no pós-venda como saudáveis
UPDATE "Lead" SET "health" = 'HEALTHY', "healthUpdatedAt" = COALESCE("wonAt", NOW())
WHERE "status" = 'WON' AND "kind" = 'PROSPECT';
