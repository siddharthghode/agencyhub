# Architecture Decision Records (ADRs) — AgencyHub

This log captures key architectural decisions, context, alternatives evaluated, and consequences for **AgencyHub**.

---

## ADR-001: Single-EC2 Initial Deployment Topology

- **Status:** Accepted
- **Context:** AgencyHub needs to demonstrate production-grade infrastructure (reverse proxy, API, SPA, database, CMS, monitoring, automated backups) while keeping AWS costs minimal for a portfolio/initial production footprint.
- **Decision:** Deploy all containerized workloads on a **single Ubuntu 24.04 LTS EC2 instance** using Docker Compose, with **Amazon S3** for durable off-host backups. Do **not** provision RDS, NAT Gateway, ALB, or multiple EC2 instances initially.
- **Consequences:**
  - *Positive:* Predictable, low monthly AWS cost; simplified networking and deployment pipeline.
  - *Negative:* Single point of failure and shared CPU/RAM contention across services.
  - *Mitigation:* Use Docker Compose profiles (`cms`, `monitoring`), configure swap safety, automate S3 backups, and keep configuration environment-driven so PostgreSQL can later move to RDS with minimal friction.

---

## ADR-002: Unified Monorepo Consolidation (`agencyhub`)

- **Status:** Accepted (supersedes initial dual-repo split)
- **Context:** Keeping `agencyhub` and `agencyhub-infrastructure` in two separate folders added friction for single-operator portfolio navigation and local end-to-end management while still wanting strict separation between application code and Terraform/Ansible code.
- **Decision:** Consolidate all application, Docker/Nginx, Terraform, Ansible, scripts, and documentation directories inside the single `agencyhub` repository, enforcing strict directory-level boundaries (`backend/`, `frontend/`, `nginx/`, `terraform/`, `ansible/`, `scripts/`, `docs/`) and unified `.gitignore` secret exclusions.
- **Consequences:**
  - *Positive:* Single clone/workspace for all project phases; simplified documentation links and CI triggers; directory boundaries remain cleanly enforced.
  - *Negative:* Requires careful `.gitignore` hygiene so `.tfstate`, `.tfvars`, `.env`, and SSH keys are never committed alongside app changes.

---

## ADR-003: Strict Boundary Between Terraform and Ansible

- **Status:** Accepted
- **Context:** Both Terraform and Ansible can technically perform overlapping tasks (e.g., Terraform `remote-exec` provisioners or Ansible AWS modules), which often leads to brittle, hard-to-debug automation.
- **Decision:** Terraform exclusively manages AWS cloud resources (EC2, Security Groups, IAM Role/Instance Profile, S3 bucket). Ansible exclusively manages OS configuration, system packages, Docker installation, repo cloning, `.env` rendering, container deployment, Nginx/monitoring/backup setup, and service verification.
- **Consequences:**
  - *Positive:* Clean state management, idempotent server runs, and zero reliance on fragile Terraform provisioners.

---

## ADR-004: EC2 IAM Instance Role for S3 Access (No Static AWS Keys)

- **Status:** Accepted
- **Context:** Backup scripts on the EC2 host must upload PostgreSQL dumps and media archives to Amazon S3.
- **Decision:** Attach a least-privilege IAM Role via an EC2 Instance Profile (with IMDSv2 enforced) instead of storing `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` in `.env` or Ansible variables.
- **Consequences:**
  - *Positive:* Eliminates long-lived static credentials on disk and leverages automatic AWS temporary credential rotation.

---

## ADR-005: Independent Compose Profiles for WordPress and Monitoring

- **Status:** Accepted
- **Context:** Running Django, PostgreSQL, Nginx, WordPress, Prometheus, Grafana, Node Exporter, and cAdvisor simultaneously can exhaust RAM on smaller EC2 instances (e.g., `t3.small` with 2 GB RAM).
- **Decision:** Keep the core stack (`nginx`, `frontend` static bundle, `backend`, `db`) as the default Compose target, and isolate WordPress (`--profile cms`) and Observability (`--profile monitoring`) into independently deployable profiles. Make **cAdvisor** optional based on host RAM/CPU capacity.
- **Consequences:**
  - *Positive:* Prevents OOM kills on constrained hosts while preserving full-stack capability when running on larger instances (`t3.medium`+).

---

## ADR-006: Serve React Build via Nginx Instead of Node Container in Production

- **Status:** Accepted
- **Context:** Running a Vite dev server or Node.js runtime in production consumes unnecessary memory on a single EC2 instance.
- **Decision:** Build the React + Vite + Tailwind frontend into static assets during image build / CI and serve them directly from Nginx, which also reverse-proxies `/api/*` to Django/Gunicorn.
- **Consequences:**
  - *Positive:* Minimal RAM overhead, faster static asset delivery, and reduced container count in production.

---

## ADR-007: Defer Kubernetes in Initial Implementation

- **Status:** Accepted
- **Context:** Kubernetes (EKS or self-managed k3s/kubeadm) introduces significant control-plane cost or RAM/operational overhead for a single-node deployment.
- **Decision:** Use Docker Compose + Ansible for initial orchestration and defer Kubernetes until multi-node scaling requirements justify it.
- **Consequences:**
  - *Positive:* Faster time to working production baseline, lower complexity, and full focus on solid Linux, Docker, Terraform, Ansible, and AWS fundamentals.
