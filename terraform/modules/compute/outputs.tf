output "instance_id" {
  description = "EC2 instance ID."
  value       = aws_instance.this.id
}

output "public_ip" {
  description = "Ephemeral EC2 public IPv4 address (may change after stop/start)."
  value       = aws_instance.this.public_ip
}

output "private_ip" {
  description = "EC2 private IPv4 address."
  value       = aws_instance.this.private_ip
}

output "ami_id" {
  description = "Resolved Ubuntu 24.04 LTS AMI ID."
  value       = data.aws_ami.ubuntu_2404.id
}

output "key_name" {
  description = "Attached EC2 SSH key pair name."
  value       = aws_instance.this.key_name
}
