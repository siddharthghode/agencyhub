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

> **Current Status:** Phase 1 — Architecture & Repository Foundation (no application code implemented yet).

---

## Repository Scope

This repository (`agencyhub`) owns **application code, service composition, and monitoring/proxy configurations**.

Cloud provisioning (Terraform) and server configuration management (Ansible, automation scripts, and architecture documentation) live in the companion repository: **`agencyhub-infrastructure`**.

```text
agencyhub/
├── backend/                  # Django + Django REST Framework API
├── frontend/                 # React + Vite + Tailwind CSS SPA
├── wordpress/                # WordPress integration configs / container setup
├── monitoring/               # Prometheus & Grafana configuration
├── nginx/                    # Nginx reverse proxy configuration
├── docker-compose.yml        # Local development service orchestration
├── docker-compose.prod.yml   # Single-EC2 production orchestration (with resource profiles)
├── .env.example              # Environment variable template (never commit .env)
├── .gitignore                # Git exclusions for secrets, build outputs, local state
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
2. **Strict Separation of Concerns:** Application logic (`agencyhub`) is decoupled from cloud provisioning and server setup (`agencyhub-infrastructure`).
3. **IAM-First AWS Access:** Backups to Amazon S3 use an EC2 IAM instance profile rather than static AWS access keys.
4. **Environment-Driven Configuration:** All secrets and environment settings are injected via environment variables (`.env` locally, Ansible-managed config in production).

---

## Documentation

Comprehensive architecture diagrams, design decisions, and deployment lifecycle docs are maintained in the `agencyhub-infrastructure` repository under `docs/`:
- `docs/architecture.md` — System overview, component relationships, and Mermaid diagrams
- `docs/infrastructure-design.md` — AWS single-EC2 topology, IAM, Security Groups, S3 backups
- `docs/technology-stack.md` — Stack justifications and trade-offs
- `docs/repository-structure.md` — Dual-repo boundaries and conventions
- `docs/deployment-flow.md` — End-to-end Terraform -> Ansible -> Docker Compose -> Jenkins flow
- `docs/decisions.md` — Architecture Decision Records (ADRs)

---

## Quick Start (Planned)

> Application services will be wired in subsequent phases.

1. Copy `.env.example` to `.env` and fill in local values.
2. Start the core stack with `docker compose up -d`.
3. Optionally enable WordPress (`--profile cms`) or monitoring (`--profile monitoring`).
