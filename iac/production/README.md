# CRM LocX - producao (AWS us-east-1)

Elastic Beanstalk **single instance** (sem ALB) + RDS PostgreSQL + S3/CloudFront em `crm.locxre.com`.
`/api/*` vai para o EB; o resto vai para o S3 (SPA).

Modulos Locx usados: `locx-terraform-aws-{rds,secrets-manager,s3,cloudfront,iam}`. O modulo
`locx-terraform-aws-elastic-beanstalk-environment` nao e usado porque so cria ambiente LoadBalanced.

## State (backend S3)
State em `s3://locx-crm-locx-tfstate/production/terraform.tfstate` (versionado, criptografado, lock nativo `use_lockfile`; sem DynamoDB nem Terraform Cloud).
O bucket e a role do GitHub Actions (`crm-locx-terraform-role`) vem de `iac/bootstrap`, aplicado uma unica vez por um admin da conta (**ja aplicado em 2026-11-23**; so repetir em outra conta):

```bash
cd iac/bootstrap
# 1) state local temporario (o bucket ainda nao existe): override com backend local
printf 'terraform {\n  backend "local" {}\n}\n' > backend_override.tf
terraform init -reconfigure && terraform apply
# 2) volta ao backend S3 e move o state para o bucket criado
rm backend_override.tf
terraform init -migrate-state -force-copy
rm -f terraform.tfstate terraform.tfstate.backup
```

## Primeiro uso
1. Bootstrap (acima).
2. GitHub: environment `production` no repositorio.
3. Merge em `main` com mudancas em `iac/production` aplica o stack (ou `cd iac/production && terraform init && terraform apply`, com credenciais admin).
4. `./push-env-to-secret.sh <arquivo.env>` para enviar Google, RD Station, SMTP etc. ao segredo `Production/crm-locx/app`.
5. Publicar uma Release (workflow `deploy_prod.yml`). Banco novo: rodar o seed uma vez (`npm run db:seed`) via sessao SSM.

## Notas
- O EB single instance cria um security group proprio aberto na porta 80 (nao removivel). O acesso direto ao ambiente so e bloqueado pelo nginx (403 sem o header `X-Origin-Verify`), ativo a partir do primeiro deploy. Antes dele, o ambiente responde o app de exemplo do EB.
- Nunca aumentar `MaxSize` do EB: o scheduler da API roda dentro do processo.
- A versao da aplicacao e do pipeline (`ignore_changes = [version_label]`); o Terraform nao a reverte.
- Plataforma EB (`eb_solution_stack_name`) e fixa: atualizar quando a AWS aposentar a versao.
- Segredos sao lidos a cada deploy (`.platform/hooks/prebuild/01_render_env.sh`); alterou um segredo, faca um novo deploy.
