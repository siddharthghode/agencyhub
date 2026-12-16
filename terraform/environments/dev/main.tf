locals {
  name_prefix = "${lower(var.project_name)}-${var.environment}"
}

module "networking" {
  count  = var.reuse_existing_vpc ? 0 : 1
  source = "../../modules/networking"

  name_prefix        = local.name_prefix
  vpc_cidr           = var.vpc_cidr
  public_subnet_cidr = var.public_subnet_cidr
  availability_zone  = var.availability_zone
}

locals {
  vpc_id           = var.reuse_existing_vpc ? var.existing_vpc_id : module.networking[0].vpc_id
  public_subnet_id = var.reuse_existing_vpc ? var.existing_public_subnet_id : module.networking[0].public_subnet_id
}

module "security" {
  source = "../../modules/security"

  name_prefix    = local.name_prefix
  vpc_id         = local.vpc_id
  admin_ssh_cidr = var.admin_ssh_cidr
}

module "storage" {
  source = "../../modules/storage"

  bucket_name           = var.s3_backup_bucket_name
  backup_retention_days = var.backup_retention_days
}

module "iam" {
  source = "../../modules/iam"

  name_prefix       = local.name_prefix
  backup_bucket_arn = module.storage.bucket_arn
}

module "compute" {
  source = "../../modules/compute"

  name_prefix               = local.name_prefix
  instance_type             = var.instance_type
  subnet_id                 = local.public_subnet_id
  security_group_ids        = [module.security.security_group_id]
  iam_instance_profile_name = module.iam.instance_profile_name
  ssh_key_name              = var.ssh_key_name
  create_key_pair           = var.create_key_pair
  ssh_public_key            = var.ssh_public_key
  ebs_volume_size           = var.ebs_volume_size
  ebs_volume_type           = var.ebs_volume_type
  ebs_delete_on_termination = var.ebs_delete_on_termination
}
