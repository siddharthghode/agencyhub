#!/usr/bin/env bash
set -euo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"

usage() {
  cat <<EOF
Usage: $(basename "$0") <command> [args]

Commands:
  build             Build Docker images
  up                Start core stack (db, backend, frontend, nginx)
  up-cms            Start core stack + optional WordPress CMS profile
  down              Stop containers (preserves persistent volumes)
  ps                Show service status
  logs [service]    Follow logs (all or specific service)
  migrate           Run Django database migrations
  collectstatic     Collect Django static files
  createsuperuser   Create a Django superuser interactively
  health            Check Compose service health and Nginx/API endpoints
  restart <service> Restart an individual service

Environment:
  COMPOSE_FILE      Compose file to target (default: docker-compose.prod.yml)
EOF
}

dc() {
  docker compose -f "$COMPOSE_FILE" "$@"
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
  up-cms)
    dc --profile cms up -d "$@"
    ;;
  down)
    # Never use -v here so persistent PostgreSQL/media volumes remain intact.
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
    echo "--- Nginx Health ---"
    dc exec nginx wget -q -O - http://127.0.0.1:8080/nginx-health
    echo "--- Backend Health ---"
    dc exec backend python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health/', timeout=3).read().decode())"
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
