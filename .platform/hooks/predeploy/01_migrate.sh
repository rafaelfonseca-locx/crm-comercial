#!/bin/bash
# Roda depois do npm install e antes da troca de versao: gera o Prisma Client para a plataforma
# do EB (Amazon Linux) e aplica as migrations. Se falhar, o deploy aborta e a versao atual continua no ar.
set -euo pipefail
export HOME=/root
cd /var/app/staging

PRISMA_VERSION="$(node -p "require('./apps/api/package.json').devDependencies.prisma")"
set -a; . /var/app/staging/.env; set +a

npx --yes "prisma@${PRISMA_VERSION}" generate --schema apps/api/prisma/schema.prisma
npx --yes "prisma@${PRISMA_VERSION}" migrate deploy --schema apps/api/prisma/schema.prisma
