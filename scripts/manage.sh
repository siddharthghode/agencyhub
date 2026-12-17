#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/_deploy_common.sh
source "${SCRIPT_DIR}/_deploy_common.sh"

usage() {
  cat <<EOF
Usage: $(basename "$0") <command> [args]

Commands:
  build             Build Docker images
  up                Start CloudNotify stack (db, redis, backend, celery-worker, frontend, caddy/nginx)
  down              Stop containers (preserves persistent volumes)
  ps                Show service status
  logs [service]    Follow logs (all or specific service)
  migrate           Run Django database migrations
  collectstatic     Collect Django static files
  createsuperuser   Create a Django superuser interactively
  health            Check Compose service health, Redis, Edge Proxy, and API endpoints
  restart <service> Restart an individual service
EOF
}

cmd="${1:-}"
shift || true

case "$cmd" in
  build)
    dc build "$@"
    ;;
  up)
    dc up -d "$@"
    ;;
  down)
    # Never use -v here so persistent PostgreSQL/Redis/Caddy volumes remain intact.
    dc down "$@"
    ;;
  ps)
    dc ps "$@"
    ;;
  logs)
    dc logs -f --tail=100 "$@"
    ;;
  migrate)
    dc exec backend python manage.py migrate --noinput
    ;;
  collectstatic)
    dc exec backend python manage.py collectstatic --noinput
    ;;
  createsuperuser)
    dc exec backend python manage.py createsuperuser
    ;;
  health)
    dc ps
    echo "--- Redis Health ---"
    dc exec redis redis-cli ping
    echo "--- Edge Proxy Health ---"
    if use_caddy_proxy; then
      dc exec caddy wget -q -O - http://127.0.0.1/caddy-health
    else
      dc exec nginx wget -q -O - http://127.0.0.1:8080/nginx-health
    fi
    echo "--- Backend Health ---"
    dc exec backend python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/api/health/', timeout=3).read().decode())"
    ;;
  restart)
    if [ $# -lt 1 ]; then
      echo "Error: specify a service name to restart." >&2
      exit 1
    fi
    dc restart "$1"
    ;;
  *)
    usage
    exit 1
    ;;
esac
