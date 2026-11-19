-- CreateTable
CREATE TABLE "TermsDocument" (
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "TermsDocument_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "TermsDocumentVersion" (
    "id" TEXT NOT NULL,
    "documentKey" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "effectiveAt" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TermsDocumentVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plan" (
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "monthlyPrice" DECIMAL(12,2),
    "annualPrice" DECIMAL(12,2),
    "maxUsers" INTEGER,
    "maxContracts" INTEGER,
    "features" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "excluded" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "support" TEXT,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("name")
);

-- CreateTable
CREATE TABLE "CampaignPlanPrice" (
    "id" SERIAL NOT NULL,
    "campaignId" INTEGER NOT NULL,
    "planName" TEXT NOT NULL,
    "billingCycle" "BillingCycle" NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "CampaignPlanPrice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TermsDocumentVersion_documentKey_effectiveAt_idx" ON "TermsDocumentVersion"("documentKey", "effectiveAt");

-- CreateIndex
CREATE UNIQUE INDEX "TermsDocumentVersion_documentKey_version_key" ON "TermsDocumentVersion"("documentKey", "version");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignPlanPrice_campaignId_planName_billingCycle_key" ON "CampaignPlanPrice"("campaignId", "planName", "billingCycle");

-- AddForeignKey
ALTER TABLE "TermsDocumentVersion" ADD CONSTRAINT "TermsDocumentVersion_documentKey_fkey" FOREIGN KEY ("documentKey") REFERENCES "TermsDocument"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TermsDocumentVersion" ADD CONSTRAINT "TermsDocumentVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignPlanPrice" ADD CONSTRAINT "CampaignPlanPrice_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignPlanPrice" ADD CONSTRAINT "CampaignPlanPrice_planName_fkey" FOREIGN KEY ("planName") REFERENCES "Plan"("name") ON DELETE CASCADE ON UPDATE CASCADE;


-- ---------- Valores iniciais (a gestão edita em Gestão › Termos) ----------

-- Termos gerais e anexos publicados em locx.com.br/politicas-e-termos
INSERT INTO "TermsDocument" ("key", "title", "position") VALUES
  ('GENERAL', 'Termos e condições gerais de uso', 0),
  ('ANNEX_I_SLA', 'Anexo I · Acordo de nível de serviço (SLA)', 1),
  ('ANNEX_II_PRIVACY', 'Anexo II · Política de privacidade', 2),
  ('ANNEX_III_COMMERCIAL', 'Anexo III · Pacotes para contratação e condições comerciais e de pagamento', 3),
  ('ANNEX_IV_REQUIREMENTS', 'Anexo IV · Requisitos de hardware, software e infraestrutura', 4);

INSERT INTO "TermsDocumentVersion" ("id", "documentKey", "version", "url", "effectiveAt") VALUES
  ('terms-general-1', 'GENERAL', '1.0', 'https://www.locx.com.br/politicas-e-termos/termos-e-condicoes-gerais-do-uso-da-plataforma', '2026-11-19T03:00:00Z'),
  ('terms-annex-i-1', 'ANNEX_I_SLA', '1.0', 'https://www.locx.com.br/politicas-e-termos/termos-e-condicoes-gerais-do-uso-anexo-i-acordo-de-nivel-de-servico', '2026-11-19T03:00:00Z'),
  ('terms-annex-ii-1', 'ANNEX_II_PRIVACY', '1.0', 'https://www.locx.com.br/politicas-e-termos/termos-e-condicoes-gerais-do-uso-anexo-ii-politica-de-privacidade', '2026-11-19T03:00:00Z'),
  ('terms-annex-iii-1', 'ANNEX_III_COMMERCIAL', '1.0', 'https://www.locx.com.br/politicas-e-termos/termos-e-condicoes-gerais-do-uso-anexo-iii-pacotes-para-contratacao-e-condicoes-comerciais-e-de-pagamento', '2026-11-19T03:00:00Z'),
  ('terms-annex-iv-1', 'ANNEX_IV_REQUIREMENTS', '1.0', 'https://www.locx.com.br/politicas-e-termos/termos-e-condicoes-gerais-do-uso-anexo-iv-requisitos-de-hardware-software-e-infraestrutura', '2026-11-19T03:00:00Z');

-- Condições padrão por plano (cada plano inclui o anterior)
INSERT INTO "Plan" ("name", "position", "monthlyPrice", "annualPrice", "maxUsers", "maxContracts", "features", "excluded", "support", "updatedAt") VALUES
  ('Basic', 0, 490, 392, 2, 35,
    ARRAY['Cadastros', 'Patrimônio', 'Locações', 'Financeiro', 'Boletos e remessa'], ARRAY['IA'], 'Suporte por chamado', NOW()),
  ('Pro', 1, 1215, 972, 5, 75,
    ARRAY['IA', 'Cadastro em fluxo único', 'Cobranças extras (IPTU e avulsas)', 'Painel'], ARRAY[]::TEXT[], 'Suporte por chamado', NOW()),
  ('Premium', 2, 2400, 1920, 10, 150,
    ARRAY['Fornecedores', 'Documentação', 'Jurídico', 'Imóveis de terceiros', 'Treinamento'], ARRAY[]::TEXT[], 'Atendimento prioritário', NOW()),
  ('Enterprise', 3, NULL, NULL, NULL, NULL,
    ARRAY['Customizações', 'Implantação guiada'], ARRAY[]::TEXT[], 'Atendimento dedicado', NOW());

-- Black Friday 2026: preço especial no anual (R$/mês)
INSERT INTO "Campaign" ("name", "updatedAt") VALUES ('Black Friday 2026', NOW()) ON CONFLICT ("name") DO NOTHING;

INSERT INTO "CampaignPlanPrice" ("campaignId", "planName", "billingCycle", "price")
SELECT c."id", p."plan", 'ANNUAL', p."price"
FROM "Campaign" c
CROSS JOIN (VALUES ('Basic', 313.60), ('Pro', 680.40), ('Premium', 960.00)) AS p("plan", "price")
WHERE c."name" = 'Black Friday 2026';
