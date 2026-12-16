variable "name_prefix" {
  description = "Prefix used to name IAM roles, policies, and instance profiles."
  type        = string
}

variable "backup_bucket_arn" {
  description = "ARN of the AgencyHub S3 backup bucket."
  type        = string
}
