# AgencyHub

**AgencyHub** is a full-stack Website and IT Infrastructure Management Platform built for a digital marketing and branding agency.

It centralizes management of:
- Client accounts and managed websites
- Website hosting and deployment metadata
- WordPress CMS integrations
- IT support tickets
- Server infrastructure and health status
- Website availability and performance checks
- Automated backups to AWS S3
- Infrastructure and container monitoring

> **Current Status:** Phase 8 — Unified Repository (`agencyhub`) with Backend, Frontend, WordPress Integration, Docker/Compose/Nginx, Terraform IaC, Ansible, Jenkins CI/CD (`Jenkinsfile`), and Documentation.

---

## Repository Scope

This repository (`agencyhub`) contains the complete platform in clearly separated top-level directories:

```text
agencyhub/
├── backend/                  # Django + Django REST Framework API
├── frontend/                 # React + Vite + Tailwind CSS SPA
├── wordpress/                # WordPress integration configs / container setup
├── monitoring/               # Prometheus & Grafana configuration
├── nginx/                    # Edge Nginx reverse proxy Dockerfile & routing config
├── terraform/                # AWS infrastructure provisioning (EC2, VPC, SG, IAM, S3)
├── ansible/                  # Server configuration management & deployment playbooks
├── scripts/                  # Operator & CI/CD scripts (manage.sh, deploy.sh, rollback.sh)
├── docs/                     # Architecture, Terraform, Ansible, Jenkins CI/CD & Docker docs
├── Jenkinsfile               # Declarative 12-stage Jenkins CI/CD pipeline
├── docker-compose.yml        # Local full-stack Docker Compose configuration
├── docker-compose.prod.yml   # Single-EC2 production Docker Compose configuration
├── .env.example              # Environment variable template (never commit .env)
├── .gitignore                # Git exclusions for secrets, Terraform state, build outputs
└── README.md                 # Project overview and usage guide
```

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| **Backend** | Python, Django, Django REST Framework |
| **Frontend** | React, Vite, Tailwind CSS |
| **Database** | PostgreSQL |
| **CMS Integration** | WordPress |
| **Reverse Proxy** | Nginx |
| **Monitoring** | Prometheus, Grafana, Node Exporter, cAdvisor (optional) |
| **Containers** | Docker, Docker Compose |
| **Cloud & Infra** | AWS (EC2, S3, IAM, Security Groups), Terraform, Ansible |
| **CI/CD** | Git, GitHub, Jenkins |

---

## Architecture Principles

1. **Cost-Minimized Single-EC2 Deployment:** Core services, optional WordPress, and optional monitoring run on a single Ubuntu 24.04 LTS EC2 instance using Docker Compose profiles (`cms`, `monitoring`) to manage RAM/CPU budgets.
2. **Strict Separation of Concerns:** Application logic (`backend/`, `frontend/`), container/proxy orchestration (`nginx/`, `docker-compose*.yml`), cloud provisioning (`terraform/`), and server setup (`ansible/`) live in dedicated directories with clear responsibility boundaries.
3. **IAM-First AWS Access:** Backups to Amazon S3 use an EC2 IAM instance profile rather than static AWS access keys.
4. **Environment-Driven Configuration:** All secrets and environment settings are injected via environment variables (`.env` locally, Ansible-managed config in production).

---

## Documentation

Architecture diagrams, AWS inventory, cost estimates, and deployment guides live under [`docs/`](./docs):
- [docs/architecture.md](./docs/architecture.md) — System overview, component relationships, and Mermaid diagrams
- [docs/infrastructure-design.md](./docs/infrastructure-design.md) — AWS single-EC2 topology, IAM, Security Groups, S3 backups
- [docs/technology-stack.md](./docs/technology-stack.md) — Stack justifications and trade-offs
- [docs/repository-structure.md](./docs/repository-structure.md) — Directory boundaries and ownership matrix
- [docs/deployment-flow.md](./docs/deployment-flow.md) — End-to-end Terraform -> Ansible -> Docker Compose -> Jenkins flow
- [docs/decisions.md](./docs/decisions.md) — Architecture Decision Records (ADRs)
- [docs/wordpress-integration.md](./docs/wordpress-integration.md) — WordPress REST API & Application Password setup guide
- [docs/docker-deployment.md](./docs/docker-deployment.md) — Dockerfiles, Compose topology, Nginx routing, and resource guide
- [docs/aws-inventory.md](./docs/aws-inventory.md) — Existing AWS account resource inventory (`ap-south-1`)
- [docs/cost-estimation.md](./docs/cost-estimation.md) — AWS monthly cost scenarios (`ap-south-1`)
- [docs/terraform-deployment-guide.md](./docs/terraform-deployment-guide.md) — Terraform bootstrap, state, plan/apply, SSH & teardown guide
- [ansible/README.md](./ansible/README.md) — Ansible controller setup, Vault secrets, playbook execution & verification guide
- [docs/jenkins-cicd-guide.md](./docs/jenkins-cicd-guide.md) — Jenkins CI/CD pipeline, credentials, approval gate, EC2 deploy & rollback guide

---

## Containerized Architecture

```mermaid
flowchart LR
    Client["Browser / API Client"] -->|"HTTP :80"| Nginx["Nginx Reverse Proxy (non-root :8080)"]
    Nginx -->|"/"| Frontend["Frontend Static Nginx (non-root :8080)"]
    Nginx -->|"/api/* & /admin/*"| Backend["Django + Gunicorn (non-root :8000)"]
    Nginx -->|"/static/ & /media/"| Volumes["Shared Static/Media Volumes (ro)"]
    Backend -->|"agencyhub_internal :5432"| DB["PostgreSQL 16 (postgres_data)"]
    Backend -.->|"Optional HTTPS REST API"| WP["WordPress (--profile cms)"]
```

---

## Quick Start (Docker Compose)

### 1. Configure Environment

```bash
cp .env.example .env
```

Set strong values in `.env` for:
- `DJANGO_SECRET_KEY`
- `POSTGRES_PASSWORD`
- `WORDPRESS_ENCRYPTION_KEY` (required when `DJANGO_DEBUG=False`)
- `DJANGO_ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS`

### 2. Build & Start Production Stack

```bash
./scripts/manage.sh build
./scripts/manage.sh up
./scripts/manage.sh migrate
./scripts/manage.sh createsuperuser
./scripts/manage.sh health
```

### 3. Local Full-Stack Compose Mode

Use `docker-compose.yml` to run locally (exposes PostgreSQL on `127.0.0.1:5434` and auto-runs migrations):

```bash
COMPOSE_FILE=docker-compose.yml ./scripts/manage.sh build
COMPOSE_FILE=docker-compose.yml ./scripts/manage.sh up
```

### 4. Optional WordPress CMS Profile

To start an isolated local/staging WordPress + MariaDB pair alongside AgencyHub (disabled by default to conserve RAM):

```bash
./scripts/manage.sh up-cms
```

### 5. Common Operations

- View logs: `./scripts/manage.sh logs` (or `./scripts/manage.sh logs backend`)
- Collect static files: `./scripts/manage.sh collectstatic`
- Restart a service: `./scripts/manage.sh restart backend`
- Stop containers (preserves DB & media volumes): `./scripts/manage.sh down`
