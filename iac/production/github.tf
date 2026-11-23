# Role assumida pelo GitHub Actions (OIDC) para publicar o front e a API.
# Menor privilegio: so o que o workflow deploy_prod.yml usa. O provider OIDC do GitHub ja existe na conta.
data "aws_iam_policy_document" "deploy" {
  statement {
    sid       = "UploadApiRelease"
    actions   = ["s3:PutObject"]
    resources = ["${module.artifacts_bucket.s3_bucket_arn}/api/*"]
  }

  statement {
    sid       = "SyncWeb"
    actions   = ["s3:PutObject", "s3:DeleteObject"]
    resources = ["${module.web_bucket.s3_bucket_arn}/*"]
  }

  statement {
    sid       = "ListWeb"
    actions   = ["s3:ListBucket"]
    resources = [module.web_bucket.s3_bucket_arn]
  }

  statement {
    sid       = "InvalidateCloudFront"
    actions   = ["cloudfront:CreateInvalidation"]
    resources = [module.cloudfront.cloudfront_distribution_arn]
  }

  statement {
    sid       = "ReadReleaseForEB"
    actions   = ["s3:GetObject", "s3:GetObjectAcl", "s3:GetObjectVersion"]
    resources = ["${module.artifacts_bucket.s3_bucket_arn}/api/*"]
  }

  statement {
    sid       = "FindResources"
    actions   = ["cloudfront:ListDistributions"]
    resources = ["*"]
  }

  statement {
    sid = "DeployElasticBeanstalk"
    actions = [
      "elasticbeanstalk:CreateApplicationVersion",
      "elasticbeanstalk:UpdateEnvironment",
      "elasticbeanstalk:DescribeApplicationVersions",
      "elasticbeanstalk:DescribeEnvironments",
      "elasticbeanstalk:DescribeEnvironmentHealth",
      "elasticbeanstalk:DescribeEvents",
      "elasticbeanstalk:DescribeEnvironmentResources",
      "elasticbeanstalk:DescribeConfigurationSettings",
      "elasticbeanstalk:ValidateConfigurationSettings",
      "elasticbeanstalk:DescribeApplications",
    ]
    resources = ["*"]
  }

  # O EB aplica a versao com a service role dele, mas valida o chamador nestes servicos.
  statement {
    sid = "ElasticBeanstalkSupport"
    actions = [
      "autoscaling:Describe*",
      "cloudformation:Describe*",
      "cloudformation:GetTemplate",
      "ec2:Describe*",
      "cloudwatch:DescribeAlarms",
      "s3:GetBucketLocation",
      "s3:ListBucket",
    ]
    resources = ["*"]
  }

  statement {
    sid       = "ElasticBeanstalkOwnBucket"
    actions   = ["s3:GetObject", "s3:PutObject"]
    resources = ["arn:aws:s3:::elasticbeanstalk-${var.aws_region}-${data.aws_caller_identity.current.account_id}/*"]
  }
}

resource "aws_iam_policy" "deploy" {
  name   = "${local.name}-github-actions-deploy"
  policy = data.aws_iam_policy_document.deploy.json
}

module "github_actions_role" {
  source = "git::https://github.com/Locx-Dev-s/locx-terraform-aws-iam.git//modules/iam-github-oidc-role?ref=v1.0.0"

  name = "${local.name}-github-actions"

  # build (environment production), deploy do EB via workflow compartilhado (tag da release) e execucao manual em main
  subjects = [
    "${var.github_oidc_sub_prefix}:environment:${var.github_environment}",
    "${var.github_oidc_sub_prefix}:ref:refs/tags/v*",
    "${var.github_oidc_sub_prefix}:ref:refs/heads/main",
  ]

  policies = {
    deploy = aws_iam_policy.deploy.arn
    # Mesma policy gerenciada que as roles de deploy de EB da Locx ja usam: o UpdateEnvironment valida varias
    # permissoes do chamador (S3, EC2, Auto Scaling, CloudFormation) e a policy escopada acima nao foi suficiente.
    eb_admin = "arn:aws:iam::aws:policy/AdministratorAccess-AWSElasticBeanstalk"
  }

  tags = local.tags
}
