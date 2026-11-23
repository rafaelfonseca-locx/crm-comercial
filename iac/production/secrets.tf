resource "random_password" "jwt_secret" {
  length  = 64
  special = false
}

resource "random_password" "rd_webhook_token" {
  length  = 40
  special = false
}

# Segredo compartilhado entre CloudFront e nginx: impede acesso direto ao IP/DNS da EC2.
resource "random_password" "origin_verify" {
  length  = 40
  special = false
}

# Segredos da aplicacao. Os valores gerados nascem aqui; as integracoes opcionais
# (SMTP, Google, Anthropic, RD Station) sao preenchidas depois no console do Secrets Manager
# (ignore_secret_changes evita que o Terraform sobrescreva o que for editado la).
module "app_secret" {
  source = "git::https://github.com/Locx-Dev-s/locx-terraform-aws-secrets-manager?ref=v1.0.0"

  name                    = "Production/crm-locx/app"
  description             = "Variaveis de ambiente da API do CRM LocX (producao)"
  recovery_window_in_days = 7
  ignore_secret_changes   = true

  secret_string = jsonencode({
    JWT_SECRET           = random_password.jwt_secret.result
    RD_WEBHOOK_TOKEN     = random_password.rd_webhook_token.result
    ORIGIN_VERIFY_TOKEN  = random_password.origin_verify.result
    CAL_WEBHOOK_SECRET   = ""
    SMTP_HOST            = ""
    SMTP_PORT            = "587"
    SMTP_SECURE          = "false"
    SMTP_USER            = ""
    SMTP_PASS            = ""
    SMTP_FROM            = "LocX CRM <crm@locx.com.br>"
    GOOGLE_CLIENT_ID     = ""
    GOOGLE_CLIENT_SECRET = ""
    ANTHROPIC_API_KEY    = ""
    RD_CLIENT_ID         = ""
    RD_CLIENT_SECRET     = ""
  })

  tags = local.tags
}
