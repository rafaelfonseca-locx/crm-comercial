#!/bin/bash
# Mescla as variaveis preenchidas de um .env no segredo "Production/crm-locx/app" (Secrets Manager).
# Nao imprime valores. Rode DEPOIS do primeiro terraform apply (o segredo e criado pelo Terraform).
# Uso: iac/production/push-env-to-secret.sh <arquivo.env> [secret-id]
#      Depois rode um novo deploy (workflow deploy_prod.yml): a API so le o segredo no deploy; "Restart app server" nao basta.
set -euo pipefail

FILE="${1:?informe o arquivo .env}"
SECRET_ID="${2:-Production/crm-locx/app}"
REGION="${AWS_REGION:-us-east-1}"

# Chaves que a infraestrutura define sozinha: nunca sobrescrever.
MANAGED='NODE_ENV PORT DATABASE_URL JWT_SECRET RD_WEBHOOK_TOKEN WEB_ORIGIN PUBLIC_API_URL ORIGIN_VERIFY_TOKEN APP_TIMEZONE'

current=$(aws secretsmanager get-secret-value --region "$REGION" --secret-id "$SECRET_ID" --query SecretString --output text)

updates='{}'
while IFS= read -r line || [ -n "$line" ]; do
  [[ "$line" =~ ^[[:space:]]*# || "$line" != *=* ]] && continue
  key="${line%%=*}"; val="${line#*=}"
  val="${val%$'\r'}"; val="${val#\"}"; val="${val%\"}"
  [ -z "$val" ] && continue
  [[ " $MANAGED " == *" $key "* ]] && continue
  updates=$(jq -c --arg k "$key" --arg v "$val" '. + {($k): $v}' <<<"$updates")
done < "$FILE"

merged=$(jq -c -s '.[0] * .[1]' <(echo "$current") <(echo "$updates"))
aws secretsmanager put-secret-value --region "$REGION" --secret-id "$SECRET_ID" --secret-string "$merged" >/dev/null
echo "Chaves atualizadas: $(jq -r 'keys | join(", ")' <<<"$updates")"
