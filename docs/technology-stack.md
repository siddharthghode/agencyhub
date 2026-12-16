# Technology Stack — AgencyHub

This document records the approved technology stack across application, containerization, cloud infrastructure, configuration management, monitoring, and CI/CD layers, along with engineering justifications.

---

## 1. Application Layer

| Component | Technology | Why Chosen | Alternatives Considered |
| --- | --- | --- | --- |
| **Backend API** | Python + Django + Django REST Framework (DRF) | Rapid, batteries-included development (ORM, migrations, admin panel, auth, serialization), strong ecosystem for health checks, scheduled tasks, and WordPress REST API integration. | FastAPI (lighter, less built-in admin/ORM), Express.js |
| **Frontend SPA** | React + Vite + Tailwind CSS | Fast Vite builds that compile down to static HTML/JS/CSS served directly by Nginx (zero Node.js runtime RAM in production). Tailwind speeds up clean dashboard UI development. | Next.js (adds SSR Node runtime overhead on single EC2) |
| **Primary Database** | PostgreSQL | ACID compliance, strong relational modeling for clients, sites, tickets, and monitoring history, rich indexing/JSONB support, and mature `pg_dump` backup tooling. | MySQL / MariaDB (used only if required for WordPress isolation), SQLite (not suitable for concurrent production workloads) |
| **CMS Integration** | WordPress | Directly matches agency domain reality (managing client WordPress sites, plugins, uptime, and content integrations). | Ghost, Strapi |
| **API Style** | RESTful JSON APIs | Standard, debuggable, natively aligned with DRF and WordPress REST API v2. | GraphQL (unnecessary complexity for initial scope) |

---

## 2. Web Server & Containerization

| Component | Technology | Why Chosen |
| --- | --- | --- |
| **Reverse Proxy** | Nginx | Low memory footprint (~15–30 MB), serves compiled React static files efficiently, handles TLS termination, proxies `/api` to Gunicorn, and shields internal services. |
| **Containers** | Docker + Docker Compose | Ensures parity between local dev and EC2 production, isolates dependencies, and supports Compose `--profile` flags so WordPress and monitoring stacks deploy independently. |

---

## 3. Cloud Infrastructure & OS

| Component | Technology | Why Chosen |
| --- | --- | --- |
| **Cloud Provider** | AWS | Industry-standard cloud skills demonstration (EC2, S3, IAM, Security Groups). |
| **Compute OS** | Ubuntu 24.04 LTS | Long-term support stability, up-to-date kernel/Docker support, wide Ansible and community support. |
| **IaC** | Terraform | Declarative AWS provisioning with state tracking, plan previews, and clear variable/output contracts. |
| **Backup Storage** | Amazon S3 | Durable, low-cost object storage with encryption, versioning, and lifecycle retention rules. |
| **Cloud Auth** | EC2 IAM Instance Role | Eliminates static AWS access keys on disk via short-lived IMDSv2 credentials. |

---

## 4. Configuration Management & Automation

| Component | Technology | Why Chosen |
| --- | --- | --- |
| **Server Configuration** | Ansible | Agentless (SSH-based), idempotent playbooks/roles ideal for configuring a single Ubuntu EC2 node and deploying Compose updates cleanly. |
| **Scripting** | Bash & Python | Bash for lightweight backup/cron wrappers and OS diagnostics; Python for structured API/health/backup verification automation. |

---

## 5. Monitoring & Observability

| Component | Technology | Why Chosen | Resource Notes |
| --- | --- | --- | --- |
| **Metrics Store** | Prometheus | Pull-based time-series scraping of host, container, and Django metrics with flexible alerting rules. | Tuned retention (`7d`–`15d`) to bound disk & RAM on single EC2 |
| **Dashboards** | Grafana | Rich visualization of server health, container usage, API latency, and website availability. | Accessed via restricted reverse proxy or SSH tunnel |
| **Host Metrics** | Node Exporter | Minimal footprint (~15–25 MB RAM) exposing Linux CPU, memory, disk, and network metrics. | Safe even on smaller instances |
| **Container Metrics** | cAdvisor | Per-container CPU/RAM/network visibility. | **Optional:** Enabled only when EC2 RAM/CPU capacity permits (`>= 4 GB RAM`) |

---

## 6. Version Control & CI/CD

| Component | Technology | Why Chosen |
| --- | --- | --- |
| **VCS** | Git + GitHub | Single unified `agencyhub` repository with separated `backend/`, `frontend/`, `terraform/`, `ansible/`, and `docs/` directories. |
| **CI/CD** | Jenkins | Industry-relevant pipeline automation for running backend/frontend tests, building Docker images/artifacts, and triggering Ansible deployment playbooks. |
