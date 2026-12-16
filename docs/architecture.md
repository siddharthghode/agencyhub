# System Architecture — AgencyHub

## 1. Overview

**AgencyHub** is a centralized Website and IT Infrastructure Management Platform engineered for a digital marketing and branding agency. It consolidates client website inventory, hosting and deployment metadata, WordPress integrations, IT support ticketing, availability/performance checks, automated AWS S3 backups, and host/container observability into one cohesive system.

To balance real-world production patterns with minimal cloud spend, the initial architecture targets a **single Ubuntu 24.04 LTS EC2 instance** running containerized workloads managed by **Docker Compose**, fronted by **Nginx**, backed by **PostgreSQL**, and integrated with **Amazon S3** via an **EC2 IAM Instance Role**.

---

## 2. High-Level System Architecture

```mermaid
flowchart TB
    User["Agency Staff / Clients (HTTPS / HTTP)"]
    Admin["DevOps / SysAdmin (SSH Port 22)"]
    WPExternal["External Client WordPress Sites (REST API / Webhooks)"]
    Jenkins["Jenkins CI/CD Server"]
    GitHub["GitHub (agencyhub unified repository)"]

    subgraph AWS["AWS Cloud (Single-Region)"]
        subgraph EC2["EC2 Instance (Ubuntu 24.04 LTS + IAM Instance Profile)"]
            Nginx["Nginx Reverse Proxy (Ports 80 / 443)"]

            subgraph CoreStack["Core Stack (Always Running)"]
                Frontend["React + Vite + Tailwind (Static Assets / SPA)"]
                Backend["Django + DRF API (Gunicorn)"]
                Postgres["PostgreSQL Database"]
            end

            subgraph OptionalCMS["Optional CMS Profile (--profile cms)"]
                WordPress["WordPress CMS Container"]
            end

            subgraph OptionalMon["Optional Monitoring Profile (--profile monitoring)"]
                Prometheus["Prometheus"]
                Grafana["Grafana"]
                NodeExp["Node Exporter"]
                cAdvisor["cAdvisor (Capacity Permitting)"]
            end

            BackupJob["Backup Automation (Bash / Python + AWS CLI)"]
        end

        S3["Amazon S3 Backup Bucket (Encrypted, Versioned)"]
    end

    User -->|"HTTP/HTTPS (80/443)"| Nginx
    Admin -->|"SSH (22)"| EC2
    Admin -.->|"SSH Tunnel to Grafana (3000)"| Grafana

    Nginx -->|"Static / SPA (/)"| Frontend
    Nginx -->|"API (/api/*, /admin/*)"| Backend
    Nginx -->|"CMS (/wp/*)"| WordPress
    Nginx -.->|"Auth / Restricted (/grafana/*)"| Grafana

    Backend -->|"TCP 5432 (Internal Network)"| Postgres
    Backend <-->|"WP REST API / Health Checks"| WordPress
    Backend <-->|"WP REST API / Uptime Probes"| WPExternal

    Prometheus -->|"Scrape /metrics"| Backend
    Prometheus -->|"Scrape :9100"| NodeExp
    Prometheus -->|"Scrape :8080"| cAdvisor
    Grafana -->|"PromQL Queries (:9090)"| Prometheus

    BackupJob -->|"pg_dump + media archive"| Postgres
    BackupJob -->|"IAM Role Auth (HTTPS)"| S3

    GitHub -->|"Webhook / Poll"| Jenkins
    Jenkins -->|"SSH + Ansible / Compose Deploy"| EC2
```

---

## 3. Application Component Relationships

| Component | Role | Communicates With | Network Exposure |
| --- | --- | --- | --- |
| **Nginx** | Reverse proxy, TLS termination, static file serving, request routing | Frontend, Backend, WordPress, Grafana (optional) | Public ports `80` / `443` |
| **React Frontend** | Agency dashboard SPA (clients, sites, tickets, health, backup logs) | Nginx (served statically), Django API (`/api/v1/*`) | Internal only (via Nginx) |
| **Django + DRF Backend** | Core domain logic, auth/RBAC, REST API, health endpoints, WP sync, ticket engine | PostgreSQL, WordPress REST APIs, S3 (backup status), Prometheus (`/metrics`) | Internal Docker bridge (`8000`) |
| **PostgreSQL** | Relational persistence for clients, websites, tickets, checks, audit logs | Django Backend, Backup Scripts | Isolated internal network (`5432`) — never exposed publicly |
| **WordPress (`cms` profile)** | Reference/agency-managed WordPress instance for CMS integration & testing | Nginx, PostgreSQL or dedicated WP DB, Django Backend | Internal Docker bridge; toggled via Compose profile |
| **Monitoring (`monitoring` profile)** | Metrics collection and visualization (Prometheus, Grafana, Node Exporter, optional cAdvisor) | Host kernel/cgroups, Django `/metrics`, Nginx | Restricted to localhost / SSH tunnel / admin CIDR |

---

## 4. Service Communication & Data Flows

1. **Client & Staff Requests:**
   - Browser requests enter via Nginx (`80`/`443`).
   - `/` serves the compiled React production bundle directly from Nginx (saving Node runtime memory in production).
   - `/api/*` and `/health/*` proxy to Gunicorn running the Django REST Framework application.
2. **WordPress Integration:**
   - Django communicates over HTTPS with both the local containerized WordPress instance (when enabled) and external client WordPress sites using WordPress REST API (`/wp-json/wp/v2/`) Application Passwords stored encrypted at rest with Fernet (`WORDPRESS_ENCRYPTION_KEY`), protected by SSRF URL validation, explicit timeouts, and RBAC (`ADMIN`/`MANAGER` manage, `DEVELOPER` read-only, `SUPPORT` denied). See [wordpress-integration.md](./wordpress-integration.md) for the setup guide.
3. **Health & Availability Monitoring:**
   - Django exposes `/api/v1/health/` (liveness + database readiness check) and optional Prometheus metrics.
   - Node Exporter collects host CPU, RAM, disk, and network metrics.
   - cAdvisor collects per-container resource metrics when instance RAM/CPU capacity permits.
4. **Backup Data Flow:**
   - Scheduled Bash/Python automation executes `pg_dump` against PostgreSQL and archives WordPress/application media.
   - Archives are encrypted/compressed locally and uploaded to Amazon S3 using `aws s3 cp` authenticated seamlessly by the EC2 IAM Instance Role.

---

## 5. Security Considerations

- **No Static Cloud Credentials:** AWS access relies solely on an EC2 IAM Instance Profile scoped strictly to `s3:PutObject`, `s3:GetObject`, `s3:ListBucket` on the dedicated backup bucket.
- **Database Isolation:** PostgreSQL listens only on an internal Docker network (`agencyhub_internal`) with `internal: true` in production; port `5432` is never mapped to the EC2 host interface or opened in AWS Security Groups.
- **Least-Privilege Ingress:**
  - `22/tcp` (SSH): Restricted to administrator IP/CIDR only (key-based auth, root login disabled, password auth disabled).
  - `80/tcp`, `443/tcp`: Open to HTTP/HTTPS traffic for Nginx.
  - `3000/tcp` (Grafana), `9090/tcp` (Prometheus), `8000/tcp` (Django), `5432/tcp` (PostgreSQL): **Closed** at the AWS Security Group level; accessed via Nginx reverse proxy or SSH port forwarding.
- **Secret Hygiene:** `.env` files, SSH keys (`.pem`), Terraform state (`.tfstate`), and Ansible vault passwords are excluded via `.gitignore`.
- **Container & Host Hardening:** Non-root container users where supported, UFW/Security Group alignment, regular unattended security updates on Ubuntu 24.04 LTS.

---

## 6. AWS Cost Considerations

The initial architecture deliberately avoids expensive managed services to keep monthly costs predictable and low:

| Excluded Resource (Initial Phase) | Cost Impact Avoided | Initial Alternative |
| --- | --- | --- |
| **Amazon RDS** | ~$15–$50+/mo baseline + Multi-AZ charges | Containerized PostgreSQL on EC2 EBS + S3 automated backups |
| **NAT Gateway** | ~$32/mo fixed + per-GB data processing | Public subnet EC2 with strict Security Group rules |
| **Application Load Balancer (ALB)** | ~$16–$22/mo fixed + LCU charges | Nginx reverse proxy on EC2 |
| **Additional EC2 Instances** | 2x–3x compute cost | Single EC2 instance with Docker Compose resource profiles |

**Resource-Aware Profile Strategy:**
Because a cost-effective EC2 instance (e.g., `t3.small` with 2 GB RAM or `t3.medium` with 4 GB RAM) has constrained memory:
- **Always On:** Nginx, Django + Gunicorn, PostgreSQL, and static React build.
- **On-Demand / Profile-Controlled:** WordPress (`--profile cms`) and Monitoring (`--profile monitoring`), with **cAdvisor** disabled on smaller instances (`<= 2 GB RAM`) where Node Exporter + Prometheus already cover essential host visibility.

---

## 7. Future Scalability Options

When traffic, SLA requirements, or client volume outgrow a single EC2 instance, the architecture can evolve incrementally without rewriting business logic:

1. **Vertical Scaling:** Upgrade EC2 instance type (`t3.small` -> `t3.medium` -> `t3.large`) and expand gp3 EBS volume online.
2. **Database Extraction:** Migrate PostgreSQL from the EC2 container to **Amazon RDS for PostgreSQL** by updating `POSTGRES_HOST` in environment configuration.
3. **Dedicated Monitoring Host:** Move Prometheus and Grafana to a separate monitoring instance or managed observability service so production app memory is uncontested.
4. **Stateless App Scaling + ALB:** Place Django/Nginx behind an **Application Load Balancer**, store uploaded media directly in **Amazon S3**, and run multiple stateless backend nodes.
5. **Orchestration Upgrade:** Transition from Docker Compose to **Amazon ECS** or **Kubernetes (EKS)** only when multi-node scheduling and zero-downtime rolling fleets justify the operational overhead.
