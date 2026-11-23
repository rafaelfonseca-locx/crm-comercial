# Pacotes da API enviados pelo CI e baixados pela EC2 durante o deploy.
module "artifacts_bucket" {
  source = "git::https://github.com/Locx-Dev-s/locx-terraform-aws-s3.git?ref=v1.0.0"

  bucket = "${local.name}-artifacts"

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true

  attach_deny_insecure_transport_policy = true

  # O EB le o pacote com a service role compartilhada (sem permissao de S3 por padrao) e a instancia
  # com a role propria: concedemos leitura aqui, no bucket, sem alterar a role compartilhada.
  attach_policy = true
  policy        = data.aws_iam_policy_document.artifacts_bucket.json

  tags = local.tags
}

data "aws_iam_policy_document" "artifacts_bucket" {
  statement {
    sid       = "EbReadReleases"
    actions   = ["s3:GetObject", "s3:GetObjectAcl", "s3:GetObjectVersion"]
    resources = ["arn:aws:s3:::${local.name}-artifacts/api/*"]

    principals {
      type = "AWS"
      identifiers = [
        data.aws_iam_role.eb_service.arn,
        aws_iam_role.eb_ec2.arn,
      ]
    }
  }

  statement {
    sid       = "EbListBucket"
    actions   = ["s3:ListBucket", "s3:GetBucketLocation", "s3:GetBucketAcl"]
    resources = ["arn:aws:s3:::${local.name}-artifacts"]

    principals {
      type = "AWS"
      identifiers = [
        data.aws_iam_role.eb_service.arn,
        aws_iam_role.eb_ec2.arn,
      ]
    }
  }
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
