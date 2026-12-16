# Repository Structure — AgencyHub

## 1. Unified Repository Strategy

AgencyHub is organized as a **single unified Git repository (`agencyhub`)** with strict top-level directory boundaries separating application code, container/proxy configuration, cloud IaC (`terraform/`), server configuration (`ansible/`), operational scripts (`scripts/`), and documentation (`docs/`).

```mermaid
flowchart LR
    subgraph Repo["Unified Repository: agencyhub"]
        subgraph App["Application & Containers"]
            A1["backend/ (Django + DRF)"]
            A2["frontend/ (React + Vite + Tailwind)"]
            A3["wordpress/ (CMS Integration)"]
            A4["monitoring/ (Prometheus + Grafana)"]
            A5["nginx/ (Edge Reverse Proxy)"]
            A6["docker-compose.yml & docker-compose.prod.yml"]
        end

        subgraph Infra["Infrastructure & Operations"]
            B1["terraform/ (AWS EC2, VPC, SG, IAM, S3)"]
            B2["ansible/ (Ubuntu Setup & Deploy)"]
            B3["scripts/ (Manage, Backup & Health Scripts)"]
            B4["docs/ (Architecture, Cost, Inventory & ADRs)"]
        end
    end

    B1 -->|"Provisions AWS"| Host["AWS EC2 (Ubuntu 24.04 LTS)"]
    B2 -->|"Configures OS & deploys"| App
    App -->|"Runs via Docker Compose on"| Host
```

---

## 2. Top-Level Directory Layout

```text
agencyhub/
├── backend/                  # Django project, DRF apps, migrations, health endpoints, Dockerfile
├── frontend/                 # React + Vite + Tailwind CSS SPA, build Dockerfile
├── wordpress/                # WordPress integration configs / future custom setup
├── monitoring/               # Prometheus scrape configs, Grafana provisioning & dashboards
├── nginx/                    # Edge Nginx reverse proxy Dockerfile and routing config
├── terraform/                # AWS provider, VPC, EC2, Security Groups, IAM, S3, state bootstrap
├── ansible/                  # Inventory, playbooks, roles (Ubuntu setup & deployment)
├── scripts/                  # Compose management (manage.sh) and operational automation scripts
├── docs/                     # Architecture, inventory, cost, WordPress, Docker, and ADR docs
├── docker-compose.yml        # Local full-stack orchestration
├── docker-compose.prod.yml   # Single-EC2 production orchestration with Compose profiles
├── .env.example              # Safe template documenting all required environment variables
├── .gitignore                # Excludes .env, .tfstate, .tfvars, SSH keys, venvs, node_modules
└── README.md                 # Unified project overview and quick-start guide
```

---

## 3. Strict Responsibility Matrix

| Task | Terraform (`terraform/`) | Ansible (`ansible/`) | Application (`backend/`, `frontend/`, `nginx/`) |
| --- | --- | --- | --- |
| Provision VPC, EC2, SG, IAM Role, S3 Bucket | **Yes** | No | No |
| Export EC2 Public IP & S3 Bucket Name | **Yes** | Consumes | No |
| Harden Ubuntu, install Git/Vim/curl/wget/htop/jq/tree | No | **Yes** | No |
| Install AWS CLI, Docker Engine, Docker Compose | No | **Yes** | No |
| Configure Docker permissions & swap | No | **Yes** | No |
| Clone `agencyhub` & render `.env` securely | No | **Yes** | Provides `.env.example` |
| Start/update containers & verify health | No | **Yes** | Provides Compose & `/health` |
| Implement models, migrations, APIs, React UI | No | No | **Yes** |
