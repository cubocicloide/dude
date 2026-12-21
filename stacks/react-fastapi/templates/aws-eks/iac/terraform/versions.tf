terraform {
  # 1.11 for the write-only RDS password (password_wo) the RDS module v7 requires.
  required_version = ">= 1.11.1"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 3.0"
    }
    helm = {
      source  = "hashicorp/helm"
      version = "~> 3.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }

  # Partial backend: the concrete bucket/key/table are supplied per environment
  # via `-backend-config=environments/<env>/backend.hcl` at `terraform init`.
  # This keeps a single root usable both locally and from CI/CD.
  backend "s3" {}
}
