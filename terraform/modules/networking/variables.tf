variable "name_prefix" {
  description = "Prefix used to name networking resources."
  type        = string
}

variable "vpc_cidr" {
  description = "CIDR block for the AgencyHub VPC."
  type        = string
}

variable "public_subnet_cidr" {
  description = "CIDR block for the public subnet."
  type        = string
}

variable "availability_zone" {
  description = "Availability Zone for the public subnet."
  type        = string
}
