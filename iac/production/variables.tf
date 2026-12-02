variable "aws_region" {
  description = "Regiao AWS. CloudFront exige certificado ACM em us-east-1."
  type        = string
  default     = "us-east-1"
}

variable "domain_name" {
  description = "Dominio publico do CRM (front e API respondem no mesmo host: /api/* vai para a EC2)."
  type        = string
  default     = "crm.locxre.com"
}

variable "route53_zone_id" {
  description = "Hosted zone onde o registro do CRM e criado (locxre.com)."
  type        = string
  default     = "Z05571741C93O0G1G5NW2"
}

variable "acm_certificate_arn" {
  description = "ARN do certificado ACM (us-east-1) que cobre domain_name. Fixo de proposito: buscar o mais recente por dominio trocava o certificado do CloudFront sozinho quando alguem emitia outro *.locxre.com. O ACM renova no mesmo ARN; so mude este valor ao migrar para um certificado novo."
  type        = string
  default     = "arn:aws:acm:us-east-1:201966102763:certificate/8e86d616-768b-42e1-8445-31c20dd81588"

  validation {
    condition     = can(regex("^arn:aws:acm:us-east-1:[0-9]{12}:certificate/", var.acm_certificate_arn))
    error_message = "O certificado do CloudFront precisa estar em us-east-1 (arn:aws:acm:us-east-1:...)."
  }
}

variable "instance_type" {
  description = "Tipo da instancia unica da API."
  type        = string
  default     = "t3.micro"
}

variable "eb_solution_stack_name" {
  description = "Plataforma do Elastic Beanstalk (Node.js 22 / Amazon Linux 2023). Plataformas antigas sao aposentadas pela AWS: atualizar de tempos em tempos."
  type        = string
  default     = "64bit Amazon Linux 2023 v6.12.4 running Node.js 22"
}

variable "root_volume_size" {
  description = "Tamanho (GB) do disco da EC2."
  type        = number
  default     = 20
}

variable "db_instance_class" {
  description = "Classe do RDS PostgreSQL."
  type        = string
  default     = "db.t4g.micro"
}

variable "db_allocated_storage" {
  description = "Armazenamento inicial (GB) do RDS."
  type        = number
  default     = 20
}

variable "db_max_allocated_storage" {
  description = "Limite do autoscaling de armazenamento (GB) do RDS."
  type        = number
  default     = 100
}

variable "github_repository" {
  description = "Repositorio autorizado a assumir a role de deploy via OIDC."
  type        = string
  default     = "Locx-Dev-s/crm-locx"
}

# O repositorio usa o subject OIDC imutavel (embute os IDs do dono e do repo).
# Conferir: gh api repos/Locx-Dev-s/crm-locx/actions/oidc/customization/sub
variable "github_oidc_sub_prefix" {
  description = "Prefixo do claim sub do OIDC do GitHub para este repositorio."
  type        = string
  default     = "Locx-Dev-s@63725450/crm-locx@1451618768"
}

variable "github_environment" {
  description = "GitHub Environment usado pelo workflow de deploy."
  type        = string
  default     = "production"
}
