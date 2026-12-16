variable "aws_region" {
  description = "AWS region for the Terraform remote state S3 bucket."
  type        = string
  default     = "ap-south-1"
}

variable "project_name" {
  description = "Project tag value."
  type        = string
  default     = "AgencyHub"
}

variable "state_bucket_name" {
  description = "Globally unique S3 bucket name to store AgencyHub Terraform remote state."
  type        = string
}
