# Docker, Compose & Nginx Deployment Guide — CloudNotify

## Container Architecture

- **Internal Network (`cloudnotify_internal`, `internal: true` in prod):** `db` (PostgreSQL 16), `redis` (Redis 7)
- **Edge Network (`cloudnotify_edge`):** `nginx` (`:80 -> :8080`), `backend` (`daphne` `:8000`), `frontend` (`:8080`)
- **Egress Network (`cloudnotify_egress`):** `celery-worker` (allows outbound HTTPS to Amazon SES and IMDSv2 `169.254.169.254` while keeping DB/Redis isolated)

## Common Commands

```bash
# Local development stack
docker compose up -d --build

# Production stack (on EC2)
docker compose -f docker-compose.prod.yml ps
./scripts/manage.sh health
./scripts/manage.sh logs celery-worker
```
