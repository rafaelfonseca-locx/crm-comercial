terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # Primeira execucao: usar backend_override.tf com backend local, apply e terraform init -migrate-state (ver iac/production/README.md).
  backend "s3" {
    bucket       = "locx-crm-locx-tfstate"
    key          = "bootstrap/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Project   = "crm-locx"
      ManagedBy = "terraform"
    }
  }
}
