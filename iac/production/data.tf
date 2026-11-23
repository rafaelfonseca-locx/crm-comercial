data "aws_caller_identity" "current" {}

# VPC padrao da conta (locx-default-vpc). Sem NAT Gateway: a EC2 fica numa subnet publica
# com Elastic IP e o RDS fica privado (sem IP publico, so aceita a EC2).
data "aws_vpc" "default" {
  default = true
}

data "aws_subnets" "default_az" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.default.id]
  }

  filter {
    name   = "default-for-az"
    values = ["true"]
  }
}

data "aws_ec2_managed_prefix_list" "cloudfront" {
  name = "com.amazonaws.global.cloudfront.origin-facing"
}

data "aws_acm_certificate" "this" {
  domain      = var.acm_certificate_domain
  statuses    = ["ISSUED"]
  most_recent = true
}

locals {
  name = "crm-locx-production"

  tags = {
    Project     = "crm-locx"
    Environment = "production"
    ManagedBy   = "terraform"
    Repository  = "https://github.com/${var.github_repository}"
  }

  subnet_ids = sort(data.aws_subnets.default_az.ids)
}
