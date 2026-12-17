# CloudNotify — Jenkins CI/CD Pipeline Guide

## Pipeline Overview ([Jenkinsfile](file:///home/archsid/git/agencyhub/Jenkinsfile))

1. **Checkout** (`pollSCM('H/5 * * * *')` on `main`)
2. **Backend Dependency Installation** (`python:3.12-slim`)
3. **Django System Checks & Lint** (`manage.py check`, `ruff check`, `ruff format --check`)
4. **Automated Backend Tests** (`pytest` with transient PostgreSQL 16 + Redis 7 containers, including `RedisChannelLayer`)
5. **Frontend Dependency Installation** (`node:22-alpine`)
6. **Frontend Lint & Tests** (`npm run lint && npm test`)
7. **Frontend Production Build** (`npm run build`)
8. **Docker Image Build & Tag** (`cloudnotify-backend`, `cloudnotify-frontend`, `cloudnotify-nginx` + `.env` layer check)
9. **Registry Push** (optional `PUSH_TO_GHCR=true` using `agencyhub-ghcr-creds`)
10. **Deployment Approval** (`submitter: siddharthghode`)
11. **Deploy to EC2** (`scripts/deploy.sh` via SSH using `agencyhub-ec2-ssh` & `agencyhub-ec2-host`)
12. **Health Check & Deployment Verification** (`/nginx-health`, `/api/health/` DB+Redis check, `/`, `docker compose ps`)

## Rollback on EC2

```bash
bash scripts/rollback.sh [short_or_full_sha]
```
