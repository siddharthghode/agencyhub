# Deployment Flow — AgencyHub

## 1. End-to-End Lifecycle

Provisioning and deployment follow a strict four-stage pipeline so cloud state, OS state, and application releases remain clean and repeatable:

1. **Stage 1 — Cloud Provisioning (Terraform):** Creates AWS EC2, Security Group, IAM Role/Instance Profile, and S3 backup bucket.
2. **Stage 2 — Host Configuration (Ansible):** Connects over SSH to Ubuntu 24.04 LTS, installs utilities (`git`, `vim`, `curl`, `wget`, `htop`, `jq`, `tree`), AWS CLI, Docker Engine, and Docker Compose, and configures Docker group permissions.
3. **Stage 3 — Application & Stack Deployment (Ansible + Docker Compose):** Clones `agencyhub`, renders `.env` from secure variables, launches core containers (`nginx`, `backend`, `frontend`, `db`), and optionally activates `--profile cms` and `--profile monitoring`.
4. **Stage 4 — Continuous Integration & Delivery (GitHub + Jenkins):** Runs automated tests/linting on commits and triggers zero-guesswork redeployments via Ansible or SSH + Compose.

---

## 2. Provisioning & Deployment Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    actor DevOps as DevOps Engineer / Jenkins
    participant TF as Terraform (terraform/)
    participant AWS as AWS (EC2, SG, IAM, S3)
    participant ANS as Ansible (ansible/)
    participant EC2 as Ubuntu 24.04 EC2 Host
    participant GH as GitHub (agencyhub)

    DevOps->>TF: terraform plan & terraform apply
    TF->>AWS: Provision EC2, Security Group, IAM Role, S3 Bucket
    AWS-->>TF: Output Public IP, Instance ID, S3 Bucket Name

    DevOps->>ANS: Run Ansible Playbook against EC2 IP
    ANS->>EC2: Install base packages (git, vim, curl, wget, htop, jq, tree)
    ANS->>EC2: Install AWS CLI, Docker Engine, Docker Compose, set permissions
    ANS->>EC2: Configure Nginx, monitoring & S3 backup cron/scripts
    ANS->>EC2: Clone agencyhub repo from GitHub
    EC2->>GH: git pull / checkout target branch
    ANS->>EC2: Write .env securely (DB creds, S3 bucket, Django secret)
    ANS->>EC2: docker compose -f docker-compose.prod.yml up -d --build
    EC2->>EC2: Run Django migrations & verify /api/v1/health/
    ANS-->>DevOps: Deployment & service verification summary
```

---

## 3. Jenkins CI/CD Pipeline Flow

See [docs/jenkins-cicd-guide.md](./jenkins-cicd-guide.md) for the full 12-stage `Jenkinsfile`, credential setup, approval gate, and `scripts/rollback.sh` procedure.

```mermaid
flowchart LR
    Commit["Git Push to agencyhub (main / test branch)"] --> Trigger["Jenkins PollSCM / Webhook"]
    Trigger --> LintTest["Backend (Ruff + Pytest/Postgres) & Frontend (ESLint + Vitest + Vite)"]
    LintTest -->|"Pass"| BuildCheck["Build Deterministic SHA Docker Images"]
    BuildCheck --> Gate["Deployment Approval Gate"]
    Gate -->|"Approved"| Deploy["SSH (agencyhub) -> scripts/deploy.sh"]
    Deploy --> Verify["Health Check (/nginx-health, /api/v1/health/, /)"]
```

---

## 4. Independent Deployment Profiles

Because EC2 RAM/CPU is finite, deployments support selective activation via Docker Compose profiles:

| Profile Command | Active Services | When Used |
| --- | --- | --- |
| `docker compose -f docker-compose.prod.yml up -d` | `nginx`, `frontend` (static), `backend`, `db` | Minimal core AgencyHub footprint |
| `... --profile cms up -d` | Core + `wordpress` | When hosting/testing integrated WordPress CMS |
| `... --profile monitoring up -d` | Core + `prometheus`, `grafana`, `node-exporter` (and `cadvisor` if enabled) | Full observability mode |
| `... --profile cms --profile monitoring up -d` | All services | Full stack on `t3.medium` (4 GB RAM) or larger |

---

## 5. Post-Deployment Verification Checklist

Ansible's verification tasks confirm:
1. Docker daemon is active and non-root deploy user can run `docker ps`.
2. Core containers (`db`, `backend`, `frontend` build, `nginx`) are healthy/running.
3. Django `/api/v1/health/` returns HTTP `200 OK` with database connectivity confirmed.
4. Nginx serves the React SPA over HTTP/HTTPS without 502/504 errors.
5. AWS CLI on EC2 resolves IAM Instance Role identity (`aws sts get-caller-identity`) and can list the S3 backup bucket.
6. If monitoring is enabled, Prometheus targets report `UP` and Grafana responds locally.
