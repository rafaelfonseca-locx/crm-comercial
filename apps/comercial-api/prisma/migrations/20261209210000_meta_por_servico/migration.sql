-- Meta por serviço do catálogo (0 = meta da linha, do executivo ou total)
ALTER TABLE "Goal" ADD COLUMN "serviceId" INTEGER NOT NULL DEFAULT 0;
DROP INDEX "Goal_month_line_userId_key";
CREATE UNIQUE INDEX "Goal_month_line_userId_serviceId_key" ON "Goal"("month", "line", "userId", "serviceId");
