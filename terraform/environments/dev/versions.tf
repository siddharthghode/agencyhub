terraform {
  required_version = ">= 1.10.0, < 2.0.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
  }

  # Uncomment after bootstrapping the state bucket in terraform/bootstrap/state-backend/
  # and run: terraform init -migrate-state -backend-config=backend.hcl
  # backend "s3" {
  #   encrypt      = true
  #   use_lockfile = true
  # }
}
