-- Cadência de retomada D0/D2/D5/D10
ALTER TABLE "Lead" ADD COLUMN "cadenceStartedAt" TIMESTAMP(3);
ALTER TABLE "Activity" ADD COLUMN "cadenceDay" INTEGER;
