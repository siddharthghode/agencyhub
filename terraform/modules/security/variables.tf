variable "name_prefix" {
  description = "Prefix used to name security resources."
  type        = string
}

variable "vpc_id" {
  description = "VPC ID where the security group will be created."
  type        = string
}

variable "admin_ssh_cidr" {
  description = "Administrator public IPv4 CIDR permitted for SSH (port 22)."
  type        = string

  validation {
    condition     = can(cidrhost(var.admin_ssh_cidr, 0)) && var.admin_ssh_cidr != "0.0.0.0/0"
    error_message = "admin_ssh_cidr must be a valid IPv4 CIDR and must never be 0.0.0.0/0."
  }
}
