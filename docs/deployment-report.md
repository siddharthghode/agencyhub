# CloudNotify Transformation & Deployment Report

**Date:** 2026-12-18  
**Project:** AgencyHub → CloudNotify (`ap-south-1`)

---

## 1. AWS & Host Infrastructure Summary
- **AWS Region:** `ap-south-1`
- **EC2 Instance ID:** `i-0d6a65ca13c2f4e7f` (`agencyhub-dev-ec2`, `t3.small`, Ubuntu 24.04.5 LTS `x86_64`)
- **Public IP (EIP):** `16.4.65.113` (`eipalloc-0cdbf51ce18635b12`)
- **Private IP:** `10.20.1.81`
- **VPC / Subnet:** `vpc-0063ca50ea4c31b42` (`10.20.0.0/16`) / `subnet-097662d2ab13106f7` (`10.20.1.0/24`)
- **Security Group:** `sg-06676e92db33f2cea` (SSH updated to `152.56.5.160/32`; HTTP `80` and HTTPS `443` open)
- **IAM Role / Instance Profile:** `agencyhub-dev-ec2-role` / `agencyhub-dev-ec2-profile`
  - Added inline policy `cloudnotify-dev-ses-send-policy` (`ses:SendEmail`, `ses:SendRawEmail` in `ap-south-1`)
- **IMDSv2 Configuration:** Updated `HttpPutResponseHopLimit` from `1` to `2` (`State: applied`) so Dockerized `celery-worker` can access EC2 IAM role credentials.
- **Application URL (after push + deploy):** `http://16.4.65.113/` (Swagger Docs: `http://16.4.65.113/api/docs/`)

---

## 2. Verification Status Matrix

### Local Verification (Completed & Passing)
| Check | Result | Scope / Notes |
| --- | --- | --- |
| Backend `manage.py check` | **PASS** | 0 issues |
| Backend `ruff check .` & `ruff format --check .` | **PASS** | 53 files formatted & lint-clean |
| Backend `pytest` (`postgres:16-alpine` + `redis:7-alpine`) | **PASS (16/16)** | 80% coverage; mocked boto3 SESv2 client; includes `RedisChannelLayer` WebSocket auth & isolation tests |
| Frontend `eslint`, `vitest`, `tsc -b && vite build` | **PASS (6/6 tests)** | React Bits UI (`BlurText`, `ShinyText`, `SpotlightCard`, `CountUp`, `FadeContent`) + live WS hook |
| Docker Compose full-stack local E2E (`cn-localtest`) | **PASS** | All 6 containers (`db`, `redis`, `backend` Daphne ASGI, `celery-worker`, `frontend`, `nginx`) `healthy`; `/api/health/` DB+Redis connected; registration, key isolation, rate limit `429`, idempotency, Postgres restart persistence, and live `ws://.../ws/notifications/` (`PENDING` → `PROCESSING` → `FAILED`) frames verified |

### Remote EC2 & Pipeline Status (Pending Manual Git Push)
| Item | Current Observed Status | Action Required |
| --- | --- | --- |
| **Git Push** | **Not pushed** (per rule: no automated commits or Git pushes) | Manually review `git status` / `git diff`, commit, and push to `origin/main` |
| **EC2 Running Containers** | Currently running previous `agencyhub-*` containers (`agencyhub-nginx-1`, `agencyhub-backend-1`, `agencyhub-db-1`, `agencyhub-frontend-1`) | Will roll over to CloudNotify (`db`, `redis`, `backend`, `celery-worker`, `frontend`, `nginx`) upon Ansible/Jenkins deployment |
| **PostgreSQL & Redis Connectivity** | Verified locally in Docker Compose; on EC2, `agencyhub-db-1` is healthy and preserves `postgres_data` volume | Verified after rollout via `/api/health/` |
| **Celery Worker Status** | Verified locally in Docker Compose (`cn-localtest-celery-worker-1` healthy & consuming Redis tasks) | Verified on EC2 after rollout |
| **Nginx Status** | `agencyhub-nginx-1` healthy on EC2 (`http://16.4.65.113/nginx-health` → `healthy`) | Updated config deploys with next rollout |
| **Jenkins Pipeline (`cloudnotify-pipeline`)** | Updated in local Jenkins (`http://localhost:8081/job/cloudnotify-pipeline/`) pointing to `https://github.com/siddharthghode/cloudnotify.git` (`main`) | Verify `agencyhub-ec2-host` Jenkins credential is `16.4.65.113`, then approve deployment in Stage 10 |
| **SES Verification Status** | `project-deployment-user` lacked `ses:GetAccount` / `ses:ListEmailIdentities` permissions; IAM send policy (`cloudnotify-dev-ses-send-policy`) attached to `agencyhub-dev-ec2-role` | Verify sender identity (`AWS_SES_FROM_EMAIL`) and test recipient (if in sandbox) in AWS Console (`ap-south-1`), and set `aws_ses_from_email` in `ansible/inventory/dev/group_vars/all.yml` |

---

## 3. Outstanding Issues & Next Steps for Operator
1. **Verify SES Sender Identity:** Confirm a verified sender email/domain in Amazon SES (`ap-south-1`) and set `aws_ses_from_email` in [all.yml](file:///home/archsid/git/agencyhub/ansible/inventory/dev/group_vars/all.yml).
2. **Verify Jenkins Credential `agencyhub-ec2-host`:** Ensure it points to `16.4.65.113` (not the old IP `15.206.68.162`).
3. **Commit & Push Manually:** Commit the CloudNotify changes and push to `origin/main`.
4. **Deploy & Verify:** Run Ansible `ansible-playbook -i inventory/dev/hosts.yml playbooks/deploy_cloudnotify.yml` (to update `/home/ubuntu/agencyhub/.env` with `16.4.65.113` and SES/Redis vars) or approve `cloudnotify-pipeline` in Jenkins, then verify `http://16.4.65.113/api/health/` and test real SES email delivery to a verified recipient.
