-- AlterTable
ALTER TABLE "Deal" ADD COLUMN     "archivedAt" TIMESTAMP(3);

CREATE INDEX "Deal_archivedAt_idx" ON "Deal"("archivedAt");
