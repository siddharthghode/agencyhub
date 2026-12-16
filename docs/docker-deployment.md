# Docker, Compose & Nginx Deployment Guide — AgencyHub

## 1. Container & Network Architecture

```mermaid
flowchart TB
    Internet["Client / Operator Browser"] -->|"HTTP (${NGINX_HTTP_PORT:-80}) -> :8080"| Nginx

    subgraph EdgeNet["agencyhub_edge (Bridge Network)"]
        Nginx["nginx (nginxinc/nginx-unprivileged:1.27-alpine)"]
        Frontend["frontend (React/Vite Dist -> unprivileged Nginx :8080)"]
        Backend["backend (python:3.12-slim + Gunicorn :8000)"]
    end

    subgraph InternalNet["agencyhub_internal (internal: true)"]
        DB["db (postgres:16-alpine :5432)"]
        WPDB["wordpress_db (mariadb:11.4, --profile cms)"]
        WP["wordpress (wordpress:6.7, --profile cms)"]
    end

    Nginx -->|"/"| Frontend
    Nginx -->|"/api/*, /admin/*"| Backend
    Nginx -->|"/static/, /media/ (ro)"| SharedVol["static_volume & media_volume"]
    Backend -->|"rw"| SharedVol
    Backend -->|"TCP 5432"| DB
    DB --- PGVol["postgres_data (Named Volume)"]
    WP -->|"TCP 3306"| WPDB
```

---

## 2. Image & Security Design

| Service | Base Image | User | Exposed Host Port | Key Hardening |
| --- | --- | --- | --- | --- |
| `nginx` | `nginxinc/nginx-unprivileged:1.27-alpine` | non-root (`nginx`) | `${NGINX_HTTP_PORT:-80}:8080` | `cap_drop: [ALL]`, `no-new-privileges`, `server_tokens off`, security headers, 10 MB body limit |
| `frontend` | `node:22-alpine` → `nginxinc/nginx-unprivileged:1.27-alpine` | non-root (`nginx`) | None (edge network only) | Multi-stage build, `VITE_API_BASE_URL=/api/v1`, SPA `try_files` |
| `backend` | `python:3.12-slim` (builder + runtime) | non-root (`appuser` 10001) | None (edge + internal only) | `cap_drop: [ALL]`, `no-new-privileges`, Gunicorn (2 workers × 2 threads), no `.env` or tests copied |
| `db` | `postgres:16-alpine` | `postgres` | None in prod | Isolated on `internal: true` network; named `postgres_data` volume |

---

## 3. Nginx Routing & TLS Readiness

- `/` → Proxied to `frontend:8080` (handles React Router client-side fallback to `/index.html`).
- `/api/` → Proxied to `backend:8000` (includes `/api/v1/*`, `/api/schema/`, `/api/docs/`, `/api/redoc/`).
- `/admin/` → Proxied to `backend:8000`.
- `/static/` & `/media/` → Served directly by Nginx from read-only `static_volume` and `media_volume`.
- `/nginx-health` → Returns `200 healthy` for Docker healthcheck.
- **TLS Note:** HTTP is served by default until TLS certificates (e.g., Let's Encrypt) are configured in a later deployment phase (`DJANGO_TLS_ENABLED=False` in `.env.example`). Enable `DJANGO_TLS_ENABLED=True` only once HTTPS termination is active on Nginx.

---

## 4. Resource Budget (Single EC2 Target)

| Service Group | Estimated Steady RAM | Disk / Image Footprint | Notes |
| --- | --- | --- | --- |
| `nginx` + `frontend` | ~25–40 MB | ~55 MB each | Unprivileged Alpine Nginx |
| `backend` (Gunicorn 2×2) | ~180–280 MB | ~260 MB | Tunable via `GUNICORN_WORKERS` / `GUNICORN_THREADS` |
| `db` (PostgreSQL 16) | ~60–140 MB | ~240 MB + `postgres_data` | Depends on working dataset size |
| **Core Stack Total** | **~270–460 MB** | **~600 MB images** | Fits comfortably on `t3.small` (2 GB RAM) |
| Optional `--profile cms` (`wordpress` + `wordpress_db`) | ~300–500 MB | ~900 MB images | Disabled by default; recommended `t3.medium` (4 GB RAM) if combined with monitoring |

---

## 5. Production Secret Management

- Generate strong unique values for `DJANGO_SECRET_KEY`, `POSTGRES_PASSWORD`, and `WORDPRESS_ENCRYPTION_KEY` in `.env` (permissions `0600` on server).
- Never commit `.env` to Git (`.gitignore` and `.dockerignore` exclude `.env`).
- In Phase 6/7 (Terraform + Ansible), secrets are injected securely during deployment rather than baked into Docker images.

---

## 6. Operator Lifecycle Commands

Using `scripts/manage.sh` in `agencyhub/`:

```bash
./scripts/manage.sh build           # Build backend, frontend, and nginx images
./scripts/manage.sh up              # Start core stack (db, backend, frontend, nginx)
./scripts/manage.sh migrate         # Apply Django migrations
./scripts/manage.sh collectstatic   # Collect Django static assets into static_volume
./scripts/manage.sh createsuperuser # Create initial ADMIN superuser
./scripts/manage.sh health          # Verify container health & HTTP health probes
./scripts/manage.sh logs backend    # Stream logs for backend
./scripts/manage.sh restart nginx   # Restart single service
./scripts/manage.sh down            # Stop containers WITHOUT deleting volumes
```
