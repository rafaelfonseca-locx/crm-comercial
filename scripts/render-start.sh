#!/usr/bin/env bash
# Sobe a versão de teste online no Render (render.yaml). Uso: scripts/render-start.sh comercial|re
# Os dois apps dividem o banco gratuito do Render, cada um no seu schema do Postgres.
# Os dados são fictícios (seed com exemplos). Nunca aponte este script para o banco de produção.
set -euo pipefail

app="${1:?informe comercial ou re}"
if [ -z "${SEED_PASSWORD:-}" ]; then
	echo "Defina SEED_PASSWORD (senha de teste) nas variáveis do serviço no Render." >&2
	exit 1
fi

export DATABASE_URL="${DATABASE_URL}?schema=${app}"
export WEB_ORIGIN="${WEB_ORIGIN:-${RENDER_EXTERNAL_URL:-http://localhost:${PORT:-3000}}}"
export PUBLIC_API_URL="${PUBLIC_API_URL:-$WEB_ORIGIN}"
email="${SEED_ADMIN_EMAIL:-rafael.fonseca@locx.com.br}"

case "$app" in
comercial)
	api=apps/comercial-api
	export WEB_DIST_DIR="$PWD/apps/comercial-web/dist"
	seed_args=(--admin "$email" "Rafael Fonseca" --exemplos --historico)
	;;
re)
	api=apps/api
	export WEB_DIST_DIR="$PWD/apps/web/dist"
	seed_args=()
	;;
*)
	echo "App desconhecido: $app" >&2
	exit 1
	;;
esac

npm run db:deploy --workspace "$api"
npm run db:seed --workspace "$api" -- "${seed_args[@]}"
cd "$api"
exec node dist/index.js
