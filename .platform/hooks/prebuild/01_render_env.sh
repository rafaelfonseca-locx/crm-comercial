#!/bin/bash
# Roda no deploy do EB, antes do npm/start: monta /var/app/staging/.env (lido pelo dotenv da API)
# a partir do Secrets Manager e grava o token de origem usado pelo nginx.
set -euo pipefail
export HOME=/root

get() { /opt/elasticbeanstalk/bin/get-config environment -k "$1"; }

export AWS_DEFAULT_REGION="$(get AWS_REGION)"
APP_JSON="$(aws secretsmanager get-secret-value --secret-id "$(get APP_SECRET_ID)" --query SecretString --output text)"
DB_JSON="$(aws secretsmanager get-secret-value --secret-id "$(get DB_SECRET_ID)" --query SecretString --output text)"
export APP_JSON DB_JSON
export DB_HOST="$(get DB_HOST)" DB_PORT="$(get DB_PORT)" DB_NAME="$(get DB_NAME)"

umask 077
node -e '
const app = JSON.parse(process.env.APP_JSON);
const db = JSON.parse(process.env.DB_JSON);
const { DB_HOST, DB_PORT, DB_NAME } = process.env;
// dotenv nao desfaz escapes: escolhe a aspa que nao aparece no valor
const sq = String.fromCharCode(39), bt = String.fromCharCode(96);
const q = (v) => {
  v = String(v);
  if (!/["\r\n]/.test(v)) return `"${v}"`;
  if (!v.includes(sq) && !/[\r\n]/.test(v)) return `${sq}${v}${sq}`;
  return `${bt}${v}${bt}`;
};
const lines = [
  `DATABASE_URL=${q(`postgresql://${encodeURIComponent(db.username)}:${encodeURIComponent(db.password)}@${DB_HOST}:${DB_PORT}/${DB_NAME}?schema=public&sslmode=require`)}`,
];
for (const [k, v] of Object.entries(app)) {
  if (v === "" || k === "ORIGIN_VERIFY_TOKEN") continue;
  lines.push(`${k}=${q(v)}`);
}
require("fs").writeFileSync("/var/app/staging/.env", lines.join("\n") + "\n");
require("fs").writeFileSync("/etc/nginx/crm-origin-verify.conf",
  `if ($http_x_origin_verify != ${q(app.ORIGIN_VERIFY_TOKEN)}) { return 403; }\n`, { mode: 0o644 });
'
# O servico (web.service) roda como o usuario webapp; sem isso o dotenv nao consegue ler o arquivo
chown webapp:webapp /var/app/staging/.env
chmod 0600 /var/app/staging/.env
