-- Quantas vezes a data da reunião foi mudada depois de marcada
ALTER TABLE "Activity" ADD COLUMN "rescheduledCount" INTEGER NOT NULL DEFAULT 0;
