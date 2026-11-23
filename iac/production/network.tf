# Instancia do EB: porta 80 liberada para o CloudFront (prefix list gerenciada pela AWS).
# ATENCAO: o EB single instance anexa tambem o proprio AWSEBSecurityGroup, aberto em 0.0.0.0/0:80,
# que nao da para remover por configuracao. A protecao contra acesso direto e o header
# X-Origin-Verify checado no nginx (.platform/nginx/conf.d/elasticbeanstalk/00_crm.conf).
# Acesso administrativo por SSM Session Manager, sem SSH.
resource "aws_security_group" "api" {
  name        = "${local.name}-api"
  description = "CRM LocX API: entrada somente do CloudFront"
  vpc_id      = data.aws_vpc.default.id

  tags = { Name = "${local.name}-api" }
}

resource "aws_vpc_security_group_ingress_rule" "api_from_cloudfront" {
  security_group_id = aws_security_group.api.id
  description       = "HTTP vindo do CloudFront"
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
  prefix_list_id    = data.aws_ec2_managed_prefix_list.cloudfront.id
}

resource "aws_vpc_security_group_egress_rule" "api_all" {
  security_group_id = aws_security_group.api.id
  description       = "Saida liberada (RDS, Secrets Manager, S3, SSM, APIs externas)"
  ip_protocol       = "-1"
  cidr_ipv4         = "0.0.0.0/0"
}

# RDS: so aceita a instancia da API.
resource "aws_security_group" "db" {
  name        = "${local.name}-db"
  description = "CRM LocX PostgreSQL: entrada somente da API"
  vpc_id      = data.aws_vpc.default.id

  tags = { Name = "${local.name}-db" }
}

resource "aws_vpc_security_group_ingress_rule" "db_from_api" {
  security_group_id            = aws_security_group.db.id
  description                  = "PostgreSQL vindo da instancia da API"
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
  referenced_security_group_id = aws_security_group.api.id
}
