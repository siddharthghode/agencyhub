# CloudNotify — Deployment Flow

1. **Local / CI Validation:** Run `ruff`, `pytest` (Postgres + Redis), `eslint`, `vitest`, `vite build`, and Docker image builds.
2. **Git Push & Jenkins Trigger:** Push to `main`; Jenkins runs CI stages and waits for manual deployment approval.
3. **EC2 Rollout (`scripts/deploy.sh` or Ansible `deploy_cloudnotify.yml`):**
   - Preserves existing `.env` (`0600`) and persistent volumes (`postgres_data`, `redis_data`).
   - Brings up `db` and `redis` and waits for readiness.
   - Runs `python manage.py migrate --noinput`.
   - Recreates `backend` (Daphne ASGI), `celery-worker`, `frontend`, and `nginx`.
   - Verifies `/nginx-health`, `/api/health/` (`database: connected`, `redis: connected`), `/ws/notifications/` ASGI route, and `/`.
