output "url" {
  value = "https://${var.domain_name}"
}

output "eb_application_name" {
  value = aws_elastic_beanstalk_application.api.name
}

output "eb_environment_name" {
  value = aws_elastic_beanstalk_environment.api.name
}

output "eb_cname" {
  description = "Origem da API no CloudFront"
  value       = aws_elastic_beanstalk_environment.api.cname
}

output "cloudfront_distribution_id" {
  value = module.cloudfront.cloudfront_distribution_id
}

output "web_bucket" {
  value = module.web_bucket.s3_bucket_id
}

output "artifacts_bucket" {
  value = module.artifacts_bucket.s3_bucket_id
}

output "app_secret_arn" {
  description = "Preencher aqui as integracoes opcionais (SMTP, Google, Anthropic, RD Station)"
  value       = module.app_secret.secret_arn
}

output "rds_endpoint" {
  value = module.rds.db_instance_address
}

output "github_actions_role_arn" {
  value = module.github_actions_role.arn
}

output "rd_webhook_url_hint" {
  value = "https://${var.domain_name}/api/integrations/rd-station/webhook?token=<RD_WEBHOOK_TOKEN do segredo>"
}
