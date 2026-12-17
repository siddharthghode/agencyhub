# Infrastructure Design — CloudNotify

## 1. Design Goals

- **Single-Instance Efficiency:** Run all initial workloads cleanly on one AWS EC2 instance running **Ubuntu 24.04 LTS**.
- **Strict Boundary Separation:** Terraform owns AWS cloud primitives; Ansible owns OS configuration and container rollout; the application repo owns runtime logic.
- **Zero Static Secrets on Host:** AWS API calls (S3 backups) authenticate through an attached **EC2 IAM Instance Role**.
- **Reproducible & Idempotent Provisioning:** Infrastructure and host configuration can be torn down, rebuilt, and re-applied safely.

---

## 2. AWS Infrastructure Topology

```mermaid
flowchart LR
    subgraph Internet["Public Internet"]
        AdminIP["Admin IP / CIDR"]
        WebUsers["Web Traffic (HTTP / HTTPS)"]
    end

    subgraph AWS["AWS Region (e.g., us-east-1)"]
        subgraph VPC["Default / Dedicated VPC (Public Subnet)"]
            SG["Security Group (22 from Admin, 80 & 443 Public)"]
            EC2["EC2 Instance (Ubuntu 24.04 LTS, EBS gp3, Elastic IP optional)"]
            IAM["IAM Role + Instance Profile (Least-Privilege S3 Access)"]
        end
        S3["Amazon S3 Bucket (SSE-S3/KMS, Versioning, Lifecycle Rules)"]
    end

    AdminIP -->|"SSH 22/tcp"| SG
    WebUsers -->|"HTTP 80 / HTTPS 443"| SG
    SG --> EC2
    IAM -.->|"Attached Metadata Credentials (IMDSv2)"| EC2
    EC2 -->|"Backup Uploads / Restores (HTTPS 443)"| S3
```

---

## 3. AWS Resource Inventory (Terraform Scope)

Terraform (`terraform/`) provisions **only** the foundational AWS layer:

1. **Compute (`aws_instance`):**
   - OS: Ubuntu 24.04 LTS (official Canonical AMI lookup via `data "aws_ami"`).
   - Instance type: Parameterized via variable (recommended `t3.small` for core + lightweight monitoring, or `t3.medium` when running core + WordPress + full monitoring simultaneously).
   - Root block device: `gp3` EBS volume (e.g., 20–30 GB, encrypted at rest).
   - Metadata service: Enforce **IMDSv2** (`http_tokens = "required"`) to harden IAM credential retrieval.
2. **Networking & Firewall (`aws_security_group`):**
   - Ingress `22/tcp`: Restricted strictly to configurable `admin_cidr` variable (never `0.0.0.0/0` in production).
   - Ingress `80/tcp`: `0.0.0.0/0` (HTTP -> redirects to HTTPS or serves Nginx).
   - Ingress `443/tcp`: `0.0.0.0/0` (HTTPS via Nginx).
   - Egress: Allow outbound HTTPS/DNS/apt/Docker Hub/GitHub traffic (`0.0.0.0/0` or scoped as required).
   - **No public ingress** for `5432` (PostgreSQL), `8000` (Django), `9090` (Prometheus), or `3000` (Grafana).
3. **Identity & Access (`aws_iam_role`, `aws_iam_policy`, `aws_iam_instance_profile`):**
   - Trust policy: `ec2.amazonaws.com`.
   - Permissions: Scoped solely to the AgencyHub S3 backup bucket (`s3:ListBucket` on bucket ARN; `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` on `bucket-arn/*`).
4. **Backup Storage (`aws_s3_bucket` + security sub-resources):**
   - Block all public access (`aws_s3_bucket_public_access_block`).
   - Server-side encryption enabled by default.
   - Versioning enabled for accidental overwrite protection.
   - Lifecycle policy to expire or transition old backup objects (cost control).
5. **Outputs:**
   - Instance ID, public IP / DNS, S3 bucket name and ARN, IAM role ARN, and an optional generated Ansible inventory snippet or output values consumed by automation.

> **Explicitly Excluded in Initial Phase:** RDS, NAT Gateway, Application Load Balancer (ALB), Auto Scaling Groups, EKS, and multi-EC2 topologies.

---

## 4. Network Access Matrix

| Port / Protocol | Source | Destination | Purpose | Exposed via SG? |
| --- | --- | --- | --- | --- |
| `22/tcp` | Admin CIDR | EC2 Host | SSH administration & Ansible execution | Yes (restricted CIDR) |
| `80/tcp` | `0.0.0.0/0` | EC2 -> Nginx | Web UI & HTTP->HTTPS redirect | Yes |
| `443/tcp` | `0.0.0.0/0` | EC2 -> Nginx | TLS-encrypted web & API traffic | Yes |
| `8000/tcp` | Nginx container | Django container | Reverse-proxied REST API calls | No (Docker internal) |
| `5432/tcp` | Django / Backup script | PostgreSQL container | Relational database queries & `pg_dump` | No (Docker internal) |
| `9090/tcp` | Grafana / SSH tunnel | Prometheus container | Metrics scraping & PromQL queries | No (localhost/internal) |
| `3000/tcp` | SSH tunnel / Nginx | Grafana container | Observability dashboards | No (localhost/internal) |

---

## 5. Capacity & Memory Planning (Single EC2)

Running multiple stacks simultaneously on one VM requires explicit memory budgeting and swap safety:

| Workload Group | Approximate RAM Footprint | Deployment Mode | Notes |
| --- | --- | --- | --- |
| Ubuntu OS + Docker Daemon | ~300–450 MB | Always active | Plus 1–2 GB swap file configured by Ansible as an OOM safety net |
| **Core Stack** (Nginx, Django/Gunicorn, PostgreSQL) | ~550–850 MB | Always active (`docker-compose.prod.yml` default) | React is built into static assets served by Nginx (~20 MB) |
| **CMS Stack** (`--profile cms`: WordPress + DB) | ~350–550 MB | Independently deployable | Can share PostgreSQL/separate DB or toggle off when unused |
| **Monitoring Stack** (`--profile monitoring`: Prometheus, Grafana, Node Exporter) | ~450–700 MB | Independently deployable | Add **cAdvisor** (~150–250 MB) only on `>= 4 GB RAM` (`t3.medium`+) |

**Sizing Recommendation:**
- **`t3.small` (2 vCPU, 2 GB RAM):** Sufficient for Core Stack + Node Exporter/lightweight monitoring or Core + WordPress (with swap configured). Keep cAdvisor disabled.
- **`t3.medium` (2 vCPU, 4 GB RAM):** Comfortable for Core Stack + WordPress + Prometheus + Grafana + Node Exporter + cAdvisor running simultaneously.

---

## 6. Backup & Disaster Recovery Architecture

1. **Database Backups:** Automated `pg_dump` (custom/compressed format) triggered via cron/systemd timer or Ansible-configured script.
2. **Application & CMS Artifacts:** Compressed tarballs of media/WordPress uploads (`wp-content/uploads`) and non-secret config metadata.
3. **Off-Host Durability:** Uploaded via `aws s3 cp` using the EC2 IAM Instance Profile to `s3://<bucket>/backups/postgres/YYYY-MM-DD/` and `s3://<bucket>/backups/media/YYYY-MM-DD/`.
4. **Recovery Validation:** Periodic restore tests into a local/staging PostgreSQL container to verify backup integrity.
