# Pacotes da API enviados pelo CI e baixados pela EC2 durante o deploy.
module "artifacts_bucket" {
  source = "git::https://github.com/Locx-Dev-s/locx-terraform-aws-s3.git?ref=v1.0.0"

  bucket = "${local.name}-artifacts"

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true

  attach_deny_insecure_transport_policy = true

  tags = local.tags
}

resource "aws_s3_bucket_lifecycle_configuration" "artifacts" {
  bucket = module.artifacts_bucket.s3_bucket_id

  rule {
    id     = "expire-old-releases"
    status = "Enabled"

    filter {
      prefix = "api/"
    }

    expiration {
      days = 60
    }
  }
}
