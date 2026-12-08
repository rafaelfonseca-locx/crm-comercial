-- Cadência pausada quando o vendedor fala direto com o cliente fora da cadência
ALTER TABLE "DealCadence" ADD COLUMN "pausedUntil" TIMESTAMP(3);
ALTER TABLE "DealCadence" ADD COLUMN "pausedReason" TEXT;
