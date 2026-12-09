-- Meta também em quantidade de negócios ganhos (além do valor em reais)
ALTER TABLE "Goal" ADD COLUMN "count" INTEGER;
ALTER TABLE "Goal" ALTER COLUMN "amount" SET DEFAULT 0;
