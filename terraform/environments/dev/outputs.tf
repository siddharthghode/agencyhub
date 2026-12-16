output "aws_region" {
  description = "AWS region where resources are provisioned."
  value       = var.aws_region
}

output "vpc_id" {
  description = "VPC ID."
  value       = local.vpc_id
}

output "public_subnet_id" {
  description = "Public subnet ID."
  value       = local.public_subnet_id
}

output "security_group_id" {
  description = "EC2 Security Group ID."
  value       = module.security.security_group_id
}

output "ec2_instance_id" {
  description = "AgencyHub EC2 instance ID."
  value       = module.compute.instance_id
}

output "ec2_public_ip" {
  description = "Ephemeral EC2 public IPv4 address (may change on stop/start)."
  value       = module.compute.public_ip
}

output "ec2_private_ip" {
  description = "EC2 private IPv4 address."
  value       = module.compute.private_ip
}

output "ec2_ami_id" {
  description = "Resolved Ubuntu 24.04 LTS AMI ID."
  value       = module.compute.ami_id
}

output "s3_bucket_name" {
  description = "AgencyHub S3 backup bucket name."
  value       = module.storage.bucket_name
}

output "iam_role_name" {
  description = "EC2 IAM role name."
  value       = module.iam.iam_role_name
}

output "instance_profile_name" {
  description = "EC2 IAM instance profile name."
  value       = module.iam.instance_profile_name
}
