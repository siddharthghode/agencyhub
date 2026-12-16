# Existing AWS Infrastructure Inventory (`ap-south-1`)

**Inspection Date:** 2026-12-16  
**AWS Account ID:** `493980122088`  
**IAM Caller Identity:** `arn:aws:iam::493980122088:user/project-deployment-user`  
**Primary Region:** `ap-south-1` (Mumbai)

> **Policy:** All checks were strictly read-only (`describe-*` / `list-*`). No existing AWS resources were modified, detached, or deleted.

---

## 1. EC2 Instances

| Instance ID | Name Tag | Type | AZ | State | Public IP | Private IP | Key Pair | VPC / Subnet | IAM Profile | Reuse Suitability | Est. Monthly Cost Impact |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `i-0b3fa333f13889b51` | `infrawatch-dev-ec2` | `t3.small` | `ap-south-1a` | `running` | `13.205.131.75` (EIP) | `10.0.1.20` | `projects` | `vpc-0a8fe913431df3bd3` / `subnet-07ad65fb0e4b21a06` | `infrawatch-dev-ec2-profile` | **Not suitable for sharing:** Actively hosts InfraWatch project (`t3.small` 2 GB RAM). Could only be repurposed if InfraWatch is retired. | ~$15.77/mo compute + $3.65/mo public IPv4 + $1.60/mo EBS (outside free tier) |
| `i-0f54c8c71e62773bc` | `recommondation-system` | `t3.micro` | `ap-south-1b` | `running` | `3.6.25.198` (EIP) | `172.31.0.49` | `projects` | `vpc-07ec119cb2d443db4` / `subnet-038f445deb2755347` | None | **Not recommended:** Active separate app; `t3.micro` (1 GB RAM) is tight for full AgencyHub Docker stack; unencrypted root EBS. | ~$7.88/mo compute + $3.65/mo public IPv4 + $1.60/mo EBS |
| `i-0044b9df78ee4bc49` | `file-vault` | `t3.micro` | `ap-south-1b` | `running` | `16.4.3.149` (EIP) | `172.31.14.127` | `projects` | `vpc-07ec119cb2d443db4` / `subnet-038f445deb2755347` | `project-ec2-profile` | **Not recommended:** Active FileVault project; `t3.micro` (1 GB RAM) + unencrypted root EBS. | ~$7.88/mo compute + $3.65/mo public IPv4 + $1.60/mo EBS |

---

## 2. Elastic IP Addresses

| Allocation ID | Public IP | Attached Instance | Cost Note |
| --- | --- | --- | --- |
| `eipalloc-04a827f53fbf63682` | `13.205.131.75` | `i-0b3fa333f13889b51` (`infrawatch-dev-ec2`) | ~$3.65/mo ($0.005/hr public IPv4 charge) |
| `eipalloc-08155450c4ad9368b` | `16.4.3.149` | `i-0044b9df78ee4bc49` (`file-vault`) | ~$3.65/mo ($0.005/hr public IPv4 charge) |
| `eipalloc-0508a07059ea4a4d4` | `3.6.25.198` | `i-0f54c8c71e62773bc` (`recommondation-system`) | ~$3.65/mo ($0.005/hr public IPv4 charge) |

> **Cost Warning:** Stopping an instance with an Elastic IP attached still incurs **$0.005/hr (~$3.65/mo)** for the idle/associated public IPv4/EIP. AgencyHub therefore omits an Elastic IP by default and uses an ephemeral EC2 public IPv4 address.

---

## 3. EBS Volumes

| Volume ID | Size (GiB) | Type | Encrypted | State | Attached Instance | Est. Cost |
| --- | --- | --- | --- | --- | --- | --- |
| `vol-04e8d33868bf92065` | 20 | `gp3` | `True` | `in-use` | `i-0b3fa333f13889b51` | ~$1.60/mo |
| `vol-0765ae32b223ea5ed` | 20 | `gp3` | `False` | `in-use` | `i-0f54c8c71e62773bc` | ~$1.60/mo |
| `vol-0fc5f0a52b4c9d92d` | 20 | `gp3` | `False` | `in-use` | `i-0044b9df78ee4bc49` | ~$1.60/mo |

---

## 4. VPCs, Subnets & Security Groups

| Resource ID | Type | Region | Configuration | Reuse Suitability |
| --- | --- | --- | --- | --- |
| `vpc-0a8fe913431df3bd3` | VPC (`infrawatch-dev-vpc`) | `ap-south-1` | `10.0.0.0/16`, non-default | Dedicated to InfraWatch |
| `vpc-07ec119cb2d443db4` | Default VPC | `ap-south-1` | `172.31.0.0/16`, 3 public subnets (`ap-south-1a/b/c`) | Could be reused via `reuse_existing_vpc = true`, though a clean isolated `10.20.0.0/16` VPC is preferred |
| `sg-085926219a2bff601` | Security Group (`infrawatch-dev-sg`) | `ap-south-1` | Attached to InfraWatch VPC | Do not share across projects |
| `sg-0b82b7eb9da281ede` | Security Group (`project-ec2-sg`) | `ap-south-1` | Attached to default VPC | Do not modify existing project SGs |

---

## 5. Key Pairs, S3 Buckets & IAM

| Resource | Identifier | Region | Details & Reuse Suitability |
| --- | --- | --- | --- |
| EC2 Key Pair | `projects` (`key-017013faeb3589214`) | `ap-south-1` | **Reusable:** Existing RSA key pair; local `.pem` exists on operator workstation (`~/Downloads/*/projects.pem`). |
| S3 Bucket | `project-storage-e78f2963` | Global / `ap-south-1` | Existing project bucket — keep AgencyHub backups isolated in a dedicated bucket (`agencyhub-dev-backups-*`). |
| IAM Roles | `infrawatch-dev-ec2-role`, `project-ec2-s3-role`, `EventBridgeSchedulerEC2StartStopRole` | Global | Do not reuse across unrelated buckets; create dedicated `agencyhub-dev-ec2-role`. |
| IAM Caller Check | `project-deployment-user` | Global | `iam:ListInstanceProfiles`, `iam:ListAttachedUserPolicies`, and `iam:ListUserPolicies` returned `AccessDenied` during inspection; verify IAM creation permissions before running `terraform apply`. |

---

## 6. Recommendation Summary

1. **Reuse `projects` EC2 Key Pair (`key-017013faeb3589214`)** rather than generating a new key pair.
2. **Do not share active `t3.micro` / `infrawatch-dev-ec2` hosts**; provision a dedicated `t3.small` in an isolated VPC (`10.20.0.0/16`) with encrypted 20 GB `gp3` EBS, IMDSv2, and a dedicated S3 backup bucket.
3. **Budget Check:** Three running instances (`1 × t3.small`, `2 × t3.micro`) + 3 EIPs + 60 GB EBS already consume ~$47/mo outside free-tier limits; stop or terminate unused project EC2s/EIPs before running AgencyHub continuously.
