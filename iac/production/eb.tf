# Elastic Beanstalk single instance (sem load balancer). O modulo EB da Locx so cria ambientes
# LoadBalanced, entao usamos os recursos do provider diretamente.
# O scheduler da API roda dentro do processo: MinSize = MaxSize = 1, nunca escalar horizontalmente.

resource "aws_elastic_beanstalk_application" "api" {
  name        = "crm-locx"
  description = "CRM LocX (API Node.js)"
}

resource "aws_elastic_beanstalk_environment" "api" {
  name                = local.name
  application         = aws_elastic_beanstalk_application.api.name
  solution_stack_name = var.eb_solution_stack_name
  cname_prefix        = local.name

  # Sem version_label: nasce com o app de exemplo do EB; o deploy (GitHub Actions) publica as versoes reais.

  setting {
    namespace = "aws:elasticbeanstalk:environment"
    name      = "EnvironmentType"
    value     = "SingleInstance"
  }

  setting {
    namespace = "aws:elasticbeanstalk:environment"
    name      = "ServiceRole"
    value     = data.aws_iam_role.eb_service.arn
  }

  setting {
    namespace = "aws:elasticbeanstalk:command"
    name      = "DeploymentPolicy"
    value     = "AllAtOnce"
  }

  setting {
    namespace = "aws:ec2:vpc"
    name      = "VPCId"
    value     = data.aws_vpc.default.id
  }

  setting {
    namespace = "aws:ec2:vpc"
    name      = "Subnets"
    value     = local.subnet_ids[0]
  }

  setting {
    namespace = "aws:ec2:vpc"
    name      = "AssociatePublicIpAddress"
    value     = "true"
  }

  setting {
    namespace = "aws:ec2:instances"
    name      = "InstanceTypes"
    value     = var.instance_type
  }

  setting {
    namespace = "aws:autoscaling:asg"
    name      = "MinSize"
    value     = "1"
  }

  setting {
    namespace = "aws:autoscaling:asg"
    name      = "MaxSize"
    value     = "1"
  }

  setting {
    namespace = "aws:autoscaling:launchconfiguration"
    name      = "IamInstanceProfile"
    value     = aws_iam_instance_profile.eb_ec2.name
  }

  setting {
    namespace = "aws:autoscaling:launchconfiguration"
    name      = "SecurityGroups"
    value     = aws_security_group.api.id
  }

  setting {
    namespace = "aws:autoscaling:launchconfiguration"
    name      = "RootVolumeType"
    value     = "gp3"
  }

  setting {
    namespace = "aws:autoscaling:launchconfiguration"
    name      = "RootVolumeSize"
    value     = tostring(var.root_volume_size)
  }

  setting {
    namespace = "aws:autoscaling:launchconfiguration"
    name      = "DisableIMDSv1"
    value     = "true"
  }

  setting {
    namespace = "aws:elasticbeanstalk:healthreporting:system"
    name      = "SystemType"
    value     = "enhanced"
  }

  setting {
    namespace = "aws:elasticbeanstalk:cloudwatch:logs"
    name      = "StreamLogs"
    value     = "true"
  }

  setting {
    namespace = "aws:elasticbeanstalk:cloudwatch:logs"
    name      = "RetentionInDays"
    value     = "30"
  }

  # Variaveis nao secretas. Os segredos (JWT, banco, Google...) sao lidos do Secrets Manager
  # pelo hook .platform/hooks/prebuild/01_render_env.sh a cada deploy.
  dynamic "setting" {
    for_each = {
      NODE_ENV       = "production"
      APP_TIMEZONE   = "America/Sao_Paulo"
      WEB_ORIGIN     = "https://${var.domain_name}"
      PUBLIC_API_URL = "https://${var.domain_name}"
      AWS_REGION     = var.aws_region
      APP_SECRET_ID  = module.app_secret.secret_arn
      DB_SECRET_ID   = module.rds.db_instance_master_user_secret_arn
      DB_HOST        = module.rds.db_instance_address
      DB_PORT        = tostring(module.rds.db_instance_port)
      DB_NAME        = "crm"
    }

    content {
      namespace = "aws:elasticbeanstalk:application:environment"
      name      = setting.key
      value     = setting.value
    }
  }

  lifecycle {
    # A versao e gerenciada pelo pipeline de deploy; evita o apply reverter para o app de exemplo.
    ignore_changes = [version_label]
  }

  tags = { Name = local.name }
}
