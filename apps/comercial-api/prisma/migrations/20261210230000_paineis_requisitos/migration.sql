-- Reunião em que o cliente não apareceu
ALTER TABLE "Activity" ADD COLUMN "noShow" BOOLEAN NOT NULL DEFAULT false;

-- Materiais de apoio no Playbook
ALTER TYPE "PlaybookKind" ADD VALUE 'MATERIAL';
ALTER TABLE "PlaybookItem" ADD COLUMN "url" TEXT;

-- Margem prevista por serviço
ALTER TABLE "Service" ADD COLUMN "marginPercent" DECIMAL(5,2);

-- Investimentos (CAC, payback e retorno de produto novo)
CREATE TYPE "InvestmentKind" AS ENUM ('MARKETING', 'SALES_TEAM', 'PRODUCT', 'EVENT', 'OTHER');
CREATE TABLE "Investment" (
    "id" TEXT NOT NULL,
    "month" DATE NOT NULL,
    "kind" "InvestmentKind" NOT NULL,
    "channel" TEXT NOT NULL DEFAULT '',
    "serviceId" INTEGER,
    "amount" DECIMAL(14,2) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Investment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Investment_month_idx" ON "Investment"("month");
ALTER TABLE "Investment" ADD CONSTRAINT "Investment_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Handoff ao ganhar
CREATE TYPE "HandoffScopeStatus" AS ENUM ('PENDING', 'FULL', 'PARTIAL', 'NOT_DELIVERED');
CREATE TABLE "Handoff" (
    "id" TEXT NOT NULL,
    "dealId" INTEGER NOT NULL,
    "scope" TEXT NOT NULL,
    "promisedAt" DATE NOT NULL,
    "successFeeEstimate" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "specialConditions" TEXT,
    "deliveryOwner" TEXT NOT NULL,
    "marginPlanned" DECIMAL(5,2),
    "scopeStatus" "HandoffScopeStatus" NOT NULL DEFAULT 'PENDING',
    "deliveryNote" TEXT,
    "startedAt" DATE,
    "deliveredAt" DATE,
    "successFeeActual" DECIMAL(14,2),
    "marginActual" DECIMAL(5,2),
    "satisfaction" INTEGER,
    "satisfactionNote" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Handoff_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Handoff_dealId_key" ON "Handoff"("dealId");
CREATE INDEX "Handoff_scopeStatus_idx" ON "Handoff"("scopeStatus");
ALTER TABLE "Handoff" ADD CONSTRAINT "Handoff_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
