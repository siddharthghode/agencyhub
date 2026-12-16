# Terraform Deployment, State, Reuse & Teardown Guide

---

## 1. Prerequisites & Preparation

1. **AWS CLI & Terraform:** Verify `terraform >= 1.10` and `awscli` configured (`aws sts get-caller-identity`).
2. **Current Public IP:** Always check your current public IPv4 before planning/applying, as residential/mobile ISPs rotate IPs:
   ```bash
   curl -s https://checkip.amazonaws.com
   ```
   *(Observed during Phase 6 inspection: `152.56.1.80/32`, whereas older credentials used `152.56.3.178/32`.)*
3. **SSH Key Pair:** Existing AWS key pair `projects` (`key-017013faeb3589214`) is available in `ap-south-1` with private key files under `~/Downloads/*/projects.pem` (`chmod 400`).
4. **IAM Permissions Note:** Ensure your AWS IAM user (`project-deployment-user` or admin role) permits `ec2:*`, `s3:*`, and `iam:CreateRole`/`iam:CreatePolicy`/`iam:CreateInstanceProfile`/`iam:PassRole` on `agencyhub-*` resources before running `terraform apply`.

---

## 2. Terraform State Management (Why Never Commit State & Remote S3 Backend)

### Why Terraform State Must Never Be Committed to Git
- `terraform.tfstate` can contain sensitive metadata (account IDs, ARNs, private IPs, bucket policies, or resource IDs).
- Git history has no concurrency locking, creating race conditions where two runs overwrite each other's state.

### Initial Local Workflow vs. Remote S3 State Bootstrap
1. **Initial Validation / Local Dev:** `environments/dev/versions.tf` keeps the `backend "s3"` block commented so `terraform init` and `terraform plan` work immediately with local state (ignored by `.gitignore`).
2. **Bootstrap Remote S3 State Bucket (Run Once):**
   ```bash
   cd terraform/bootstrap/state-backend
   cp terraform.tfvars.example terraform.tfvars
   # Set globally unique state_bucket_name
   terraform init
   terraform plan
   terraform apply
   ```
3. **Migrate `environments/dev` to S3 Remote State (`use_lockfile = true`):**
   - Uncomment the `backend "s3"` block in `terraform/environments/dev/versions.tf`.
   - Copy `backend.hcl.example` to `backend.hcl` and set your bootstrap bucket name.
   - Run:
     ```bash
     cd ../../environments/dev
     terraform init -migrate-state -backend-config=backend.hcl
     ```
   Terraform 1.10+ uses native S3 lockfiles (`use_lockfile = true`), avoiding extra DynamoDB table costs.

---

## 3. Running `plan` and `apply` (Operator-Controlled)

```bash
cd terraform/environments/dev
cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars:
#   admin_ssh_cidr        = "<YOUR_CURRENT_IP>/32"
#   s3_backup_bucket_name = "agencyhub-dev-backups-<unique-suffix>"

terraform fmt -check
terraform init
terraform validate
terraform plan -out=dev.tfplan
```

Review `dev.tfplan` carefully (never commit `dev.tfplan`). Apply **only** after explicit review:

```bash
terraform apply dev.tfplan
```

---

## 4. SSH Access Instructions

After `apply`, retrieve the ephemeral public IP and connect using your local `projects.pem`:

```bash
EC2_IP=$(terraform -chdir=terraform/environments/dev output -raw ec2_public_ip)
ssh -i ~/Downloads/filevault/projects.pem ubuntu@"$EC2_IP"
```

> **Note:** Because no Elastic IP is provisioned by default, `ec2_public_ip` may change after an EC2 stop/start cycle. If your local ISP IP changes, update `admin_ssh_cidr` in `terraform.tfvars`, review `terraform plan`, and re-apply.

---

## 5. Existing Infrastructure Reuse / Import Workflow

Never import or adopt an existing EC2 instance automatically without inspecting what is currently running on it:

1. **Reuse Existing VPC & Subnet (Optional):** Set `reuse_existing_vpc = true`, `existing_vpc_id`, and `existing_public_subnet_id` in `terraform.tfvars` to avoid creating a second VPC.
2. **Adopt an Existing EC2 Instance (Only if Retired & Approved):**
   - Verify no active application data remains on the target instance.
   - Add an `import {}` block or run `terraform import module.compute.aws_instance.this <instance-id>` after matching `instance_type`, `subnet_id`, and `key_name` in `terraform.tfvars`.
   - Always run `terraform plan` immediately after import to confirm zero unintended replacements (`-/+`).

---

## 6. EBS `delete_on_termination` Behavior

- `ebs_delete_on_termination` defaults to `true` for the dev environment so `terraform destroy` leaves no orphaned paid EBS volumes.
- Important data (PostgreSQL dumps & media) is offloaded to the versioned S3 backup bucket in Phase 10; set `ebs_delete_on_termination = false` if you want root disk snapshots/volumes retained after termination.

---

## 7. Infrastructure Teardown Procedure

1. Ensure any required database backups or S3 objects are archived locally if deleting the bucket.
2. Empty the S3 backup bucket (`aws s3 rm s3://<bucket-name> --recursive`) — S3 refuses bucket deletion while objects/versions remain.
3. Preview and destroy dev resources:
   ```bash
   cd terraform/environments/dev
   terraform plan -destroy
   terraform destroy
   ```
4. Leave `bootstrap/state-backend` intact unless permanently retiring the entire project (`prevent_destroy = true` protects state from accidental deletion).
