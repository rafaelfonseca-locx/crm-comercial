# Service role do Elastic Beanstalk: ja existe na conta (usada pelos outros ambientes da Locx).
data "aws_iam_role" "eb_service" {
  name = "aws-elasticbeanstalk-service-role"
}

# Role da instancia do EB: runtime do EB + SSM (acesso sem SSH) + segredos + pacotes de deploy.
data "aws_iam_policy_document" "ec2_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "eb_ec2" {
  name               = "${local.name}-eb-ec2"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume.json
}

resource "aws_iam_role_policy_attachment" "eb_ec2" {
  for_each = toset([
    "arn:aws:iam::aws:policy/AWSElasticBeanstalkWebTier",
    "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore",
  ])

  role       = aws_iam_role.eb_ec2.name
  policy_arn = each.value
}

data "aws_iam_policy_document" "eb_ec2" {
  statement {
    sid     = "ReadSecrets"
    actions = ["secretsmanager:GetSecretValue"]
    resources = [
      module.app_secret.secret_arn,
      module.rds.db_instance_master_user_secret_arn,
    ]
  }

  statement {
    sid       = "ReadReleases"
    actions   = ["s3:GetObject", "s3:GetObjectAcl", "s3:GetObjectVersion"]
    resources = ["${module.artifacts_bucket.s3_bucket_arn}/api/*"]
  }
}

resource "aws_iam_role_policy" "eb_ec2" {
  name   = "${local.name}-eb-ec2"
  role   = aws_iam_role.eb_ec2.id
  policy = data.aws_iam_policy_document.eb_ec2.json
}

resource "aws_iam_instance_profile" "eb_ec2" {
  name = "${local.name}-eb-ec2"
  role = aws_iam_role.eb_ec2.name
}
