variable "aws_region" {
  description = "Target AWS region."
  type        = string
  default     = "ap-south-1"
}

variable "project_name" {
  description = "Project name used for resource naming and tags."
  type        = string
  default     = "AgencyHub"
}

variable "environment" {
  description = "Deployment environment name (e.g., dev)."
  type        = string
  default     = "dev"
}

variable "reuse_existing_vpc" {
  description = "When true, attach resources to existing_vpc_id and existing_public_subnet_id instead of creating a new VPC."
  type        = bool
  default     = false
}

variable "existing_vpc_id" {
  description = "Existing VPC ID to reuse when reuse_existing_vpc is true."
  type        = string
  default     = ""
}

variable "existing_public_subnet_id" {
  description = "Existing public subnet ID to reuse when reuse_existing_vpc is true."
  type        = string
  default     = ""
}

variable "vpc_cidr" {
  description = "CIDR block for the dedicated AgencyHub VPC."
  type        = string
  default     = "10.20.0.0/16"
}

variable "public_subnet_cidr" {
  description = "CIDR block for the public subnet."
  type        = string
  default     = "10.20.1.0/24"
}

variable "availability_zone" {
  description = "Availability Zone for the EC2 host and public subnet."
  type        = string
  default     = "ap-south-1a"
}

variable "instance_type" {
  description = "EC2 instance type (t3.small recommended for AgencyHub Docker stack)."
  type        = string
  default     = "t3.small"
}

variable "ssh_key_name" {
  description = "AWS EC2 Key Pair name for SSH access."
  type        = string
  default     = "projects"
}

variable "create_key_pair" {
  description = "Set true only if creating a new AWS key pair from a local ssh_public_key."
  type        = bool
  default     = false
}

variable "ssh_public_key" {
  description = "Local SSH public key content when create_key_pair is true."
  type        = string
  default     = ""
}

variable "admin_ssh_cidr" {
  description = "Required administrator public IPv4 CIDR permitted for SSH port 22 (never 0.0.0.0/0)."
  type        = string

  validation {
    condition     = can(cidrhost(var.admin_ssh_cidr, 0)) && var.admin_ssh_cidr != "0.0.0.0/0"
    error_message = "admin_ssh_cidr must be supplied as a specific IPv4 CIDR (e.g., 203.0.113.10/32) and never 0.0.0.0/0."
  }
}

variable "ebs_volume_size" {
  description = "Encrypted root EBS volume size in GiB."
  type        = number
  default     = 20
}

variable "ebs_volume_type" {
  description = "Root EBS volume type."
  type        = string
  default     = "gp3"
}

variable "ebs_delete_on_termination" {
  description = "Delete root EBS volume when EC2 instance is terminated."
  type        = bool
  default     = true
}

variable "s3_backup_bucket_name" {
  description = "Globally unique S3 bucket name for AgencyHub backups."
  type        = string
}

variable "backup_retention_days" {
  description = "Retention period in days before S3 lifecycle expires old backups."
  type        = number
  default     = 30
}
