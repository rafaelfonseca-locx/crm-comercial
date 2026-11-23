variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "state_bucket_name" {
  description = "Bucket do state do Terraform do CRM (production/ e bootstrap/)."
  type        = string
  default     = "locx-crm-locx-tfstate"
}

variable "github_repository" {
  type    = string
  default = "Locx-Dev-s/crm-locx"
}

# O repositorio usa o subject OIDC imutavel (embute os IDs do dono e do repo).
# Conferir: gh api repos/Locx-Dev-s/crm-locx/actions/oidc/customization/sub
variable "github_oidc_sub_prefix" {
  type    = string
  default = "repo:Locx-Dev-s@63725450/crm-locx@1451618768"
}

variable "route53_zone_id" {
  description = "Zona onde o stack de producao cria o registro do CRM."
  type        = string
  default     = "Z05571741C93O0G1G5NW2"
}
