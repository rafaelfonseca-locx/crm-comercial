# Modulo da Locx. A senha do master e gerada e guardada pelo proprio RDS no Secrets Manager.
module "rds" {
  source = "git::https://github.com/Locx-Dev-s/locx-terraform-aws-rds?ref=v1.0.0"

  identifier = local.name

  engine               = "postgres"
  engine_version       = "16"
  family               = "postgres16"
  major_engine_version = "16"
  instance_class       = var.db_instance_class

  create_db_option_group    = false
  create_db_parameter_group = false
  create_db_subnet_group    = true
  subnet_ids                = local.subnet_ids

  allocated_storage     = var.db_allocated_storage
  max_allocated_storage = var.db_max_allocated_storage
  storage_type          = "gp3"
  storage_encrypted     = true

  db_name  = "crm"
  username = "crm"
  port     = 5432

  manage_master_user_password          = true
  manage_master_user_password_rotation = false

  vpc_security_group_ids = [aws_security_group.db.id]
  publicly_accessible    = false
  multi_az               = false

  maintenance_window      = "Sun:05:00-Sun:06:00"
  backup_window           = "03:00-04:00"
  backup_retention_period = 7

  deletion_protection              = true
  skip_final_snapshot              = false
  final_snapshot_identifier_prefix = "${local.name}-final"
  copy_tags_to_snapshot            = true
  auto_minor_version_upgrade       = true
  apply_immediately                = false

  tags = local.tags
}
