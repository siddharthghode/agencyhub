# CloudNotify Terraform Infrastructure

Declarative AWS infrastructure provisioning for **CloudNotify** targeting **`ap-south-1` (Mumbai)** (reusing existing `agencyhub-dev-*` state resources without destroying live AWS infrastructure).

> **Scope Boundary:** Terraform provisions AWS cloud primitives only (VPC, public subnet, IGW, Security Group, S3 backup bucket, EC2 IAM role/profile, and Ubuntu 24.04 LTS EC2 host). OS configuration, Docker installation, and application deployment are handled by **Ansible in Phase 7**.

---

## Architecture Diagram

```mermaid
flowchart TB
    Admin["Operator SSH (admin_ssh_cidr /32 :22)"]
    Web["Public Web Traffic (:80 / :443)"]

    subgraph AWS["AWS Region: ap-south-1"]
        subgraph VPC["CloudNotify VPC (10.20.0.0/16)"]
            IGW["Internet Gateway"]
            subgraph Subnet["Public Subnet (10.20.1.0/24, ap-south-1a)"]
                SG["Security Group (22: admin_ssh_cidr, 80 & 443: 0.0.0.0/0)"]
                EC2["EC2 Instance (Ubuntu 24.04 LTS, t3.small, 20 GB Encrypted gp3, IMDSv2)"]
            end
        end

        IAM["IAM Role + Instance Profile (Least-Privilege S3 backups/*)"]
        S3["S3 Backup Bucket (SSE-S3, Versioned, Lifecycle 30d, Public Access Blocked)"]
    end

    Admin -->|"SSH 22/tcp"| SG
    Web -->|"HTTP/HTTPS"| SG
    SG --> EC2
    IGW <--> Subnet
    IAM -.->|"IMDSv2 Temporary Credentials"| EC2
    EC2 -->|"HTTPS S3 API"| S3
```

---

## Directory Structure

```text
terraform/
├── bootstrap/
│   └── state-backend/    # Independent S3 remote state bucket (create once before migration)
├── environments/
│   └── dev/              # Primary dev environment composition
├── modules/
│   ├── networking/       # VPC, IGW, public subnet, route table
│   ├── security/         # Least-privilege EC2 Security Group
│   ├── storage/          # Encrypted, versioned S3 backup bucket + lifecycle
│   ├── iam/              # EC2 IAM Role, scoped S3 policy, Instance Profile
│   └── compute/          # Canonical Ubuntu 24.04 AMI lookup, key pair, EC2 instance
└── README.md
```

---

## Ownership Boundaries

| Owned by Terraform | Outside Terraform (Phase 7 / App) |
| --- | --- |
| VPC, Subnet, IGW, Route Table | Ubuntu package installation & swap |
| Security Group ingress/egress | Docker Engine & Docker Compose setup |
| S3 backup bucket & lifecycle policy | Nginx, Django, React, PostgreSQL containers |
| EC2 IAM Role & Instance Profile | `.env` secrets & Django migrations |
| EC2 instance, IMDSv2, encrypted EBS | Backup cron/systemd execution scripts |

---

## Quick Start

1. Review the [AWS Infrastructure Inventory](../docs/aws-inventory.md) and [Cost Estimation](../docs/cost-estimation.md).
2. Follow the [Terraform Deployment & State Guide](../docs/terraform-deployment-guide.md) to configure `terraform.tfvars` (never commit `.tfvars` or `.tfstate`).
3. Run `terraform fmt -check`, `terraform init`, `terraform validate`, and `terraform plan` inside `terraform/environments/dev/`.
