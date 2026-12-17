data "aws_ami" "ubuntu_2404" {
  most_recent = true
  owners      = ["099720109477"] # Canonical

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }

  filter {
    name   = "root-device-type"
    values = ["ebs"]
  }

  filter {
    name   = "architecture"
    values = ["x86_64"]
  }
}

data "aws_key_pair" "existing" {
  count    = var.create_key_pair ? 0 : 1
  key_name = var.ssh_key_name
}

resource "aws_key_pair" "managed" {
  count      = var.create_key_pair ? 1 : 0
  key_name   = var.ssh_key_name
  public_key = var.ssh_public_key

  tags = {
    Name = var.ssh_key_name
  }
}

locals {
  resolved_key_name = var.create_key_pair ? aws_key_pair.managed[0].key_name : data.aws_key_pair.existing[0].key_name
}

resource "aws_instance" "this" {
  ami                         = data.aws_ami.ubuntu_2404.id
  instance_type               = var.instance_type
  subnet_id                   = var.subnet_id
  vpc_security_group_ids      = var.security_group_ids
  key_name                    = local.resolved_key_name
  iam_instance_profile        = var.iam_instance_profile_name
  associate_public_ip_address = true

  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
    instance_metadata_tags      = "disabled"
  }

  root_block_device {
    volume_size           = var.ebs_volume_size
    volume_type           = var.ebs_volume_type
    encrypted             = true
    delete_on_termination = var.ebs_delete_on_termination

    tags = {
      Name = "${var.name_prefix}-root-ebs"
    }
  }

  tags = {
    Name = "${var.name_prefix}-ec2"
  }
}
