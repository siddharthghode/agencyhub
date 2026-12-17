# CloudNotify

**CloudNotify** is a lightweight, production-oriented, multi-tenant email notification delivery platform. External applications submit notification events through a secure REST API (`X-API-Key` authentication), and CloudNotify validates payloads, persists events in PostgreSQL, queues delivery jobs in Redis/Celery, and sends emails asynchronously through **Amazon SES**.

> **Note:** Transformed from the existing AgencyHub AWS/DevOps codebase while reusing existing AWS infrastructure, Terraform state, Ansible automation, Nginx edge proxy, and Jenkins CI/CD connectivity.

---

## 1. Project Overview

- **Multi-Tenant Application Registry:** Each registered application receives a one-time API key (`cn_live_...`); only a SHA-256 hash (`api_key_hash`) and `api_key_prefix` are stored in PostgreSQL.
- **Tenant-Isolated Event Ingestion:** Strict application-level isolation ensures callers only view their own applications, events, and delivery logs.
- **Reliable Asynchronous Email Delivery:** Celery workers deliver via `boto3` (`sesv2`) using the EC2 IAM instance role, with exponential backoff retries on transient errors, immediate failure on permanent SES rejections, idempotency keys, and recipient unsubscribe suppression.
- **Minimal Developer Dashboard:** Built with React + Tailwind CSS + React Bits (`BlurText`, `ShinyText`, `SpotlightCard`, `CountUp`, `FadeContent`) and paired with Swagger/OpenAPI docs at `/api/docs/`.
- **Kubernetes-Ready Architecture:** Stateless `backend` and `celery-worker` containers, externalized environment configuration, and internal-only PostgreSQL/Redis networking.

---

## 2. Architecture Diagram

```mermaid
flowchart LR
    Client["External App / Developer"] -->|"HTTPS/HTTP (X-API-Key / JWT)"| Nginx["Nginx Reverse Proxy (:80 -> :8080)"]
    Nginx -->|"/api/*, /admin/*"| Backend["Django + DRF + Daphne ASGI (:8000)"]
    Nginx -->|"/ws/notifications/"| Backend
    Nginx -->|"/*"| Frontend["React Bits Developer Dashboard (:8080)"]
    Backend -->|"SQL"| Postgres[("PostgreSQL 16 (Internal)")]
    Backend -->|"Queue / Cache / PubSub"| Redis[("Redis 7 (Internal)")]
    Redis -->|"Consume Tasks"| Celery["Celery Worker"]
    Celery -->|"Pub/Sub Status"| Redis
    Celery -->|"Update Status"| Postgres
    Celery -->|"IAM Role (IMDSv2 hop=2)"| SES["Amazon SESv2 (ap-south-1)"]
    SES -->|"Email"| Inbox["Recipient Inbox"]
```

---

## 3. Technology Stack

| Layer | Technology |
| --- | --- |
| **Backend API & WS** | Python 3.12, Django 5.2, DRF, Django Channels 4.2, Daphne ASGI, `drf-spectacular` |
| **Async Queue & Pub/Sub** | Celery 5.5, Redis 7 (`channels-redis`) |
| **Database** | PostgreSQL 16 (`psycopg`) |
| **Email Provider** | Amazon SES (`boto3` `sesv2` via EC2 IAM role) |
| **Developer Dashboard** | React 19, Vite, TypeScript, Tailwind CSS, React Bits |
| **Reverse Proxy** | Nginx (`nginx-unprivileged:1.27-alpine`) |
| **Containers** | Docker, Docker Compose |
| **AWS & Automation** | AWS EC2, VPC, IAM, S3, Terraform, Ansible, Jenkins |

---

## 4. Local Setup Instructions

### Option A: Local Backend + Tests (Virtualenv)
```bash
cd backend
cp .env.example .env
python3 -m venv .venv
.venv/bin/pip install -r requirements/development.txt
.venv/bin/python manage.py check
.venv/bin/ruff check .
.venv/bin/pytest
```

### Option B: Full-Stack Local Docker Compose
```bash
cp .env.example .env
# Edit .env with strong local values for DJANGO_SECRET_KEY and POSTGRES_PASSWORD
docker compose up -d --build
```
Access:
- Dashboard: `http://localhost/`
- Swagger UI: `http://localhost/api/docs/`
- Health Check: `http://localhost/api/health/`

---

## 5. Environment Variable Template

See [`.env.example`](file:///home/archsid/git/agencyhub/.env.example) and [`backend/.env.example`](file:///home/archsid/git/agencyhub/backend/.env.example). Key variables:

| Variable | Purpose | Example |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | Django cryptographic signing key | `<50+ char random secret>` |
| `DJANGO_ALLOWED_HOSTS` | Allowed `Host` headers | `16.4.65.113,localhost,127.0.0.1,backend` |
| `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` | PostgreSQL connection | `cloudnotify` / `cloudnotify_user` / `<secret>` |
| `CELERY_BROKER_URL` | Redis broker URL | `redis://redis:6379/0` |
| `CELERY_RESULT_BACKEND` | Redis result backend | `redis://redis:6379/1` |
| `REDIS_CACHE_URL` | Redis cache for rate limiting | `redis://redis:6379/2` |
| `AWS_REGION` | Amazon SES region | `ap-south-1` |
| `AWS_SES_FROM_EMAIL` | Verified SES sender email | `noreply@yourdomain.com` |
| `AWS_SES_CONFIGURATION_SET` | Optional SES configuration set | `""` |
| `CLOUDNOTIFY_PUBLIC_BASE_URL` | Public URL used in unsubscribe links | `http://16.4.65.113` |

---

## 6. Docker Compose Commands

| Command | Description |
| --- | --- |
| `docker compose up -d --build` | Build and start local stack (`db`, `redis`, `backend`, `celery-worker`, `frontend`, `nginx`) |
| `docker compose -f docker-compose.prod.yml ps` | Check production container status & health |
| `docker compose -f docker-compose.prod.yml logs -f celery-worker` | Follow Celery worker SES delivery logs |
| `./scripts/manage.sh health` | Run Postgres, Redis, Nginx, and API health probes |
| `./scripts/manage.sh migrate` | Apply Django migrations |
| `./scripts/manage.sh createsuperuser` | Create an admin user for the Developer Console |

---

## 7. API Documentation

Interactive OpenAPI / Swagger UI is served at **`/api/docs/`** (ReDoc at `/api/redoc/`, OpenAPI schema at `/api/schema/`).

### Endpoints
| Method & Path | Auth | Description |
| --- | --- | --- |
| `POST /api/applications/register/` | Public (throttled) | Register app and receive one-time `api_key` |
| `GET /api/applications/` | `X-API-Key` / Admin JWT | List apps (tenant-isolated for API key) |
| `GET /api/applications/<id>/` | `X-API-Key` / Admin JWT | Retrieve app metadata (never exposes key/hash) |
| `POST /api/events/` | `X-API-Key` | Validate & queue email notification (`Idempotency-Key` supported) |
| `GET /api/events/` | `X-API-Key` / Admin JWT | List notification events |
| `GET /api/events/<id>/` | `X-API-Key` / Admin JWT | Retrieve event & nested delivery status |
| `GET /api/notifications/` | `X-API-Key` / Admin JWT | List email delivery records |
| `GET /api/notifications/<id>/` | `X-API-Key` / Admin JWT | Retrieve delivery record |
| `GET /api/unsubscribe/?token=...` | Signed token | Opt out recipient email into suppression list |
| `GET /api/suppressions/` | `X-API-Key` / Admin JWT | List or add suppressed addresses |
| `GET /api/dashboard/` | `X-API-Key` / Admin JWT | Dashboard metrics and recent deliveries |
| `GET /api/health/` | Public | PostgreSQL + Redis readiness probe |
| `WS /ws/notifications/` | `?token=<jwt>` / `?api_key=<key>` | Real-time `delivery.update` stream via Redis Pub/Sub |

### Example Event Request & Response
```bash
curl -X POST http://16.4.65.113/api/events/ \
  -H "Content-Type: application/json" \
  -H "X-API-Key: cn_live_..." \
  -H "Idempotency-Key: order-101" \
  -d '{
    "event_type": "ORDER_SHIPPED",
    "recipient_email": "customer@example.com",
    "subject": "Your order has shipped",
    "message": "Your laptop is on its way."
  }'
```
Response (`201 Created`):
```json
{
  "event_id": 101,
  "status": "PENDING",
  "message": "Notification queued successfully."
}
```

---

## 8. AWS Infrastructure Details

- **Account:** `493980122088` | **Region:** `ap-south-1`
- **EC2 Instance:** `i-0d6a65ca13c2f4e7f` (`agencyhub-dev-ec2`, `t3.small`, Ubuntu 24.04.5 LTS `x86_64`)
- **Public IP (EIP):** `16.4.65.113` (`eipalloc-0cdbf51ce18635b12`) | **Private IP:** `10.20.1.81`
- **VPC / Subnet:** `vpc-0063ca50ea4c31b42` (`10.20.0.0/16`) / `subnet-097662d2ab13106f7` (`10.20.1.0/24`)
- **Security Group:** `sg-06676e92db33f2cea` (TCP 22 restricted to operator CIDR; TCP 80/443 open)
- **EBS Volume:** `vol-0dcf17a08e99f8006` (20 GiB `gp3`, KMS-encrypted)
- **IAM Role / Profile:** `agencyhub-dev-ec2-role` / `agencyhub-dev-ec2-profile` (with `agencyhub-dev-s3-backup-policy` + `cloudnotify-dev-ses-send-policy`)
- **IMDSv2:** `HttpTokens = required`, `HttpPutResponseHopLimit = 2` (allows Docker containers to read IAM role credentials)
- **S3 Backup Bucket:** `agencyhub-prod-backups-493980122088`

---

## 9. SES Configuration

- EC2 IAM role `agencyhub-dev-ec2-role` has inline policy `cloudnotify-dev-ses-send-policy` permitting `ses:SendEmail` and `ses:SendRawEmail` in `ap-south-1`.
- Before sending real emails:
  1. Verify your sender email/domain in Amazon SES (`ap-south-1`).
  2. Set `aws_ses_from_email` in [`ansible/inventory/dev/group_vars/all.yml`](file:///home/archsid/git/agencyhub/ansible/inventory/dev/group_vars/all.yml) (or `vault_aws_ses_from_email` in encrypted `vault.yml`).
  3. While in SES Sandbox mode, verify recipient test email addresses as well (or request SES production access).

---

## 10. Ansible Deployment Instructions

```bash
cd ansible
ansible all -m ping
ansible-playbook playbooks/deploy_cloudnotify.yml
ansible-playbook playbooks/verify_deployment.yml
```
- Secrets (`vault_django_secret_key`, `vault_postgres_password`) are stored encrypted in `ansible/inventory/dev/group_vars/vault.yml`.
- Ansible renders `/home/ubuntu/agencyhub/.env` (`0600`), pulls/builds images, waits for PostgreSQL & Redis, applies Django migrations, collects static files, and verifies Nginx + `/api/health/`.

---

## 11. Jenkins Pipeline Stages

[`Jenkinsfile`](file:///home/archsid/git/agencyhub/Jenkinsfile) drives the `cloudnotify-pipeline` job (preserving existing credentials `agencyhub-ec2-ssh`, `agencyhub-ec2-host`, `agencyhub-ghcr-creds`) and runs:
1. **Checkout**
2. **Backend Dependency Installation**
3. **Django System Checks & Lint** (`manage.py check`, `ruff check`, `ruff format --check`)
4. **Automated Backend Tests** (`pytest` with transient Postgres + Redis containers)
5. **Frontend Dependency Installation**
6. **Frontend Lint & Tests** (`npm run lint && npm test`)
7. **Frontend Production Build** (`npm run build`)
8. **Docker Image Build & Tag** (`cloudnotify-backend`, `cloudnotify-frontend`, `cloudnotify-nginx` + `.env` absence check)
9. **Registry Push** (optional when `PUSH_TO_GHCR=true`)
10. **Deployment Approval** (`submitter: siddharthghode`)
11. **Deploy to EC2 (Rollout & Migrations)** (`scripts/deploy.sh`)
12. **Health Check & Deployment Verification** (`/nginx-health`, `/api/health/` DB+Redis check, frontend `200`, `docker compose ps`)

> **Important:** Commit and push your local Git changes manually before triggering the Jenkins pipeline, because Jenkins checks out from `origin/main`.

---

## 12. Troubleshooting Guide

- **`400 Bad Request` from Django on EC2 IP:** Ensure `DJANGO_ALLOWED_HOSTS` in `/home/ubuntu/agencyhub/.env` includes `16.4.65.113` (re-run Ansible `deploy_cloudnotify.yml` after verifying `hosts.yml`).
- **`NoCredentialsError` in `celery-worker`:** Verify EC2 `HttpPutResponseHopLimit` is `2` (`aws ec2 describe-instances ...`) and `celery-worker` is attached to `cloudnotify_egress` in `docker-compose.prod.yml`.
- **`MessageRejected` in delivery logs:** Confirm `AWS_SES_FROM_EMAIL` (and recipient email if in SES sandbox) is verified in `ap-south-1`. Permanent SES rejections are intentionally **not** retried.
- **SSH timeout to EC2:** Check if your ISP dynamic IP changed and update `sg-06676e92db33f2cea` port `22` ingress CIDR.
