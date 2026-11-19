-- Playbook comercial: cadências por situação, roteiros por etapa e objeções
ALTER TABLE "Lead" ADD COLUMN "cadenceKey" TEXT;
ALTER TABLE "Lead" ADD COLUMN "cadenceDays" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
ALTER TABLE "Lead" ADD COLUMN "playbookChecks" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Cadências em andamento são do modelo atual (retomada D0/D2/D5/D10)
UPDATE "Lead" SET "cadenceKey" = 'RETOMADA', "cadenceDays" = ARRAY[0, 2, 5, 10]
WHERE "cadenceStartedAt" IS NOT NULL;

CREATE TABLE "PlaybookCadence" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "anchor" TEXT NOT NULL DEFAULT 'start',
    "steps" JSONB NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlaybookCadence_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PlaybookCadence_key_key" ON "PlaybookCadence"("key");

CREATE TABLE "PlaybookScript" (
    "id" SERIAL NOT NULL,
    "stage" "LeadStage" NOT NULL,
    "title" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlaybookScript_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PlaybookScript_stage_key" ON "PlaybookScript"("stage");

CREATE TABLE "PlaybookObjection" (
    "id" SERIAL NOT NULL,
    "key" TEXT,
    "stage" "LeadStage",
    "title" TEXT NOT NULL,
    "customerSays" TEXT,
    "response" TEXT NOT NULL,
    "feature" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlaybookObjection_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PlaybookObjection_key_key" ON "PlaybookObjection"("key");

CREATE TABLE "LeadObjection" (
    "id" TEXT NOT NULL,
    "leadId" INTEGER NOT NULL,
    "objectionId" INTEGER,
    "title" TEXT NOT NULL,
    "stage" "LeadStage" NOT NULL,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeadObjection_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "LeadObjection_leadId_idx" ON "LeadObjection"("leadId");
CREATE INDEX "LeadObjection_objectionId_idx" ON "LeadObjection"("objectionId");
ALTER TABLE "LeadObjection" ADD CONSTRAINT "LeadObjection_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeadObjection" ADD CONSTRAINT "LeadObjection_objectionId_fkey" FOREIGN KEY ("objectionId") REFERENCES "PlaybookObjection"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LeadObjection" ADD CONSTRAINT "LeadObjection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
