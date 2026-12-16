variable "name_prefix" {
  description = "Prefix used to name compute resources."
  type        = string
}

variable "instance_type" {
  description = "EC2 instance type."
  type        = string
}

variable "subnet_id" {
  description = "Public subnet ID for the EC2 instance."
  type        = string
}

variable "security_group_ids" {
  description = "List of Security Group IDs attached to the EC2 instance."
  type        = list(string)
}

variable "iam_instance_profile_name" {
  description = "Name of the IAM instance profile attached to the EC2 instance."
  type        = string
}

variable "ssh_key_name" {
  description = "AWS EC2 Key Pair name for SSH access."
  type        = string
}

variable "create_key_pair" {
  description = "If true, creates a new AWS key pair from ssh_public_key; if false, reuses an existing AWS key pair."
  type        = bool
  default     = false
}

variable "ssh_public_key" {
  description = "Local SSH public key material when create_key_pair is true."
  type        = string
  default     = ""
}

variable "ebs_volume_size" {
  description = "Root EBS volume size in GiB."
  type        = number
  default     = 20
}

variable "ebs_volume_type" {
  description = "Root EBS volume type."
  type        = string
  default     = "gp3"
}

variable "ebs_delete_on_termination" {
  description = "Whether the root EBS volume is deleted when the EC2 instance is terminated."
  type        = bool
  default     = true
}
