variable "bucket_name" {
  description = "Globally unique name for the AgencyHub backup S3 bucket."
  type        = string
}

variable "backup_retention_days" {
  description = "Number of days to retain backup objects before lifecycle expiration."
  type        = number
  default     = 30

  validation {
    condition     = var.backup_retention_days >= 1
    error_message = "backup_retention_days must be at least 1."
  }
}

variable "noncurrent_version_retention_days" {
  description = "Number of days to retain noncurrent backup object versions."
  type        = number
  default     = 14
}
