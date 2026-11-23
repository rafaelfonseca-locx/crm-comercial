# ---- Front (S3 + CloudFront) e roteamento /api/* para a EC2 ----

module "web_bucket" {
  source = "git::https://github.com/Locx-Dev-s/locx-terraform-aws-s3.git?ref=v1.0.0"

  bucket = "${local.name}-web"

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true

  attach_deny_insecure_transport_policy = true

  # Leitura liberada so para esta distribuicao (OAC); o modulo combina com o deny de HTTP
  attach_policy = true
  policy        = data.aws_iam_policy_document.web_bucket.json

  tags = local.tags
}

# SPA: reescreve rotas sem extensao para /index.html. Feito aqui (e nao via custom_error_response)
# para nao transformar 403/404 da API em HTML.
resource "aws_cloudfront_function" "spa_rewrite" {
  name    = "${local.name}-spa-rewrite"
  runtime = "cloudfront-js-2.0"
  comment = "Reescreve rotas do React Router para /index.html"
  publish = true

  code = <<-JS
    function handler(event) {
      var request = event.request;
      var uri = request.uri;
      if (uri.indexOf('.') === -1) {
        request.uri = '/index.html';
      }
      return request;
    }
  JS
}

module "cloudfront" {
  source = "git::https://github.com/Locx-Dev-s/locx-terraform-aws-cloudfront.git?ref=v1.1.0"

  aliases = [var.domain_name]

  comment             = "CRM LocX production"
  enabled             = true
  is_ipv6_enabled     = true
  price_class         = "PriceClass_All"
  retain_on_delete    = false
  wait_for_deployment = false
  default_root_object = "index.html"

  create_route53_record = true
  route53_zone_id       = var.route53_zone_id

  create_origin_access_control = true
  origin_access_control = {
    "s3-${local.name}" = {
      description      = var.domain_name
      origin_type      = "s3"
      signing_behavior = "always"
      signing_protocol = "sigv4"
    }
  }

  origin = {
    s3 = {
      domain_name           = module.web_bucket.s3_bucket_bucket_regional_domain_name
      origin_access_control = "s3-${local.name}"
    }

    api = {
      domain_name = aws_elastic_beanstalk_environment.api.cname
      custom_origin_config = {
        http_port              = 80
        https_port             = 443
        origin_protocol_policy = "http-only"
        origin_ssl_protocols   = ["TLSv1.2"]
        origin_read_timeout    = 60
      }
      custom_header = [{
        name  = "X-Origin-Verify"
        value = random_password.origin_verify.result
      }]
    }
  }

  default_cache_behavior = {
    target_origin_id             = "s3"
    viewer_protocol_policy       = "redirect-to-https"
    compress                     = true
    cache_policy_name            = "Managed-CachingOptimized"
    response_headers_policy_name = "Managed-SecurityHeadersPolicy"
    use_forwarded_values         = false

    function_association = {
      viewer-request = { function_arn = aws_cloudfront_function.spa_rewrite.arn }
    }
  }

  ordered_cache_behavior = [
    {
      path_pattern               = "/api/*"
      target_origin_id           = "api"
      viewer_protocol_policy     = "https-only"
      allowed_methods            = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
      cached_methods             = ["GET", "HEAD"]
      compress                   = true
      cache_policy_name          = "Managed-CachingDisabled"
      origin_request_policy_name = "Managed-AllViewerExceptHostHeader"
      use_forwarded_values       = false
    }
  ]

  viewer_certificate = {
    acm_certificate_arn      = data.aws_acm_certificate.this.arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }

  tags = local.tags
}

data "aws_iam_policy_document" "web_bucket" {
  statement {
    actions   = ["s3:GetObject"]
    resources = ["${module.web_bucket.s3_bucket_arn}/*"]

    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [module.cloudfront.cloudfront_distribution_arn]
    }
  }
}
