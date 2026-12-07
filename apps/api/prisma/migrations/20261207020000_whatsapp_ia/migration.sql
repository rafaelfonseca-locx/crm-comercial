-- Abordagem pelo WhatsApp com IA e aceite (opt-in) no lead. Só acrescenta colunas.
CREATE TYPE "WhatsappConsent" AS ENUM ('PENDING', 'OPTED_IN', 'OPTED_OUT', 'WRONG_NUMBER');

ALTER TABLE "Lead" ADD COLUMN "whatsappConsent" "WhatsappConsent" NOT NULL DEFAULT 'PENDING',
ADD COLUMN "whatsappConsentAt" TIMESTAMP(3),
ADD COLUMN "whatsappConsentText" TEXT,
ADD COLUMN "aiResearch" TEXT,
ADD COLUMN "aiMessage" TEXT,
ADD COLUMN "aiMessageAt" TIMESTAMP(3);
