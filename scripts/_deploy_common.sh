#!/usr/bin/env bash
# Shared deployment and rollback helpers for CloudNotify EC2 production stack.
# Sourced by scripts/deploy.sh and scripts/rollback.sh.

set -euo pipefail

APP_DIR="${APP_DIR:-/home/ubuntu/agencyhub}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
HISTORY_FILE="${APP_DIR}/.deploy_history"
RETAIN_RELEASES="${RETAIN_RELEASES:-3}"

log() {
  printf '[%s] %s\n' "$(date -u +'%Y-%m-%dT%H:%M:%SZ')" "$*"
}

die() {
  printf '[%s] ERROR: %s\n' "$(date -u +'%Y-%m-%dT%H:%M:%SZ')" "$*" >&2
  exit 1
}

dc() {
  IMAGE_TAG="${IMAGE_TAG}" docker compose -f "${COMPOSE_FILE}" "$@"
}

require_env_file() {
  if [ ! -f "${APP_DIR}/.env" ]; then
    die "Missing ${APP_DIR}/.env. Provision secrets via Ansible before running deployment."
  fi
}

update_env_image_tag() {
  local tag="$1"
  local env_file="${APP_DIR}/.env"
  local tmp_file
  tmp_file="$(mktemp "${APP_DIR}/.env.tmp.XXXXXX")"
  chmod 0600 "${tmp_file}"

  # Preserve all existing secrets without printing them.
  grep -v '^IMAGE_TAG=' "${env_file}" > "${tmp_file}" || true
  printf 'IMAGE_TAG=%s\n' "${tag}" >> "${tmp_file}"
  mv "${tmp_file}" "${env_file}"
  chmod 0600 "${env_file}"
}

wait_for_postgres() {
  local attempt
  for attempt in $(seq 1 20); do
    if dc exec -T db pg_isready -U agencyhub_user -d agencyhub >/dev/null 2>&1; then
      log "PostgreSQL is ready."
      return 0
    fi
    sleep 3
  done
  die "PostgreSQL did not become ready in time."
}

wait_for_redis() {
  local attempt
  for attempt in $(seq 1 20); do
    if dc exec -T redis redis-cli ping 2>/dev/null | grep -q "PONG"; then
      log "Redis is ready."
      return 0
    fi
    sleep 2
  done
  die "Redis did not become ready in time."
}

wait_for_service_health() {
  local service="$1"
  local cid status attempt
  for attempt in $(seq 1 30); do
    cid="$(dc ps -q "${service}" 2>/dev/null || true)"
    if [ -n "${cid}" ]; then
      status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "${cid}" 2>/dev/null || true)"
      if [ "${status}" = "healthy" ] || [ "${status}" = "running" ]; then
        log "Service ${service} is ${status}."
        return 0
      fi
    fi
    sleep 3
  done
  dc ps || true
  dc logs --tail=50 "${service}" || true
  die "Service ${service} failed to become healthy."
}

verify_stack_health() {
  local svc
  for svc in db redis backend celery-worker frontend nginx; do
    wait_for_service_health "${svc}"
  done

  local nginx_health api_health
  nginx_health="$(dc exec -T nginx wget -q -O - http://127.0.0.1:8080/nginx-health)"
  [ "${nginx_health}" = "healthy" ] || die "Unexpected /nginx-health response: ${nginx_health}"

  api_health="$(dc exec -T backend python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/api/health/', timeout=5).read().decode())")"
  echo "${api_health}" | grep -q '"status":"healthy"' || die "API health check failed: ${api_health}"
  echo "${api_health}" | grep -q '"database":"connected"' || die "Database connectivity check failed: ${api_health}"
  echo "${api_health}" | grep -q '"redis":"connected"' || die "Redis connectivity check failed: ${api_health}"

  dc exec -T nginx wget -q -O /dev/null http://127.0.0.1:8080/ || die "Frontend HTTP check failed."

  local ws_status
  ws_status="$(dc exec -T backend python -c "import urllib.request, urllib.error
try:
    urllib.request.urlopen('http://127.0.0.1:8000/ws/notifications/', timeout=5)
    print(200)
except urllib.error.HTTPError as e:
    print(e.code)
")"
  [ "${ws_status}" != "404" ] && [ "${ws_status}" != "502" ] || die "ASGI WebSocket route check failed: status=${ws_status}"

  log "Health verification passed: ${api_health}"
}

record_release_history() {
  local full_sha="$1"
  local short_sha="$2"
  local action="$3"

  touch "${HISTORY_FILE}"
  chmod 0600 "${HISTORY_FILE}"
  printf '%s\t%s\t%s\t%s\n' "$(date -u +'%Y-%m-%dT%H:%M:%SZ')" "${full_sha}" "${short_sha}" "${action}" >> "${HISTORY_FILE}"
}

prune_old_release_images() {
  local keep_tags img tag
  keep_tags="$(awk -F'\t' '{print $3}' "${HISTORY_FILE}" 2>/dev/null | tac | awk '!seen[$0]++' | head -n "${RETAIN_RELEASES}")"
  if [ -n "${IMAGE_TAG:-}" ]; then
    keep_tags="$(printf '%s\n%s\n' "${keep_tags}" "${IMAGE_TAG}" | sort -u)"
  fi

  for img in cloudnotify-backend cloudnotify-frontend cloudnotify-nginx; do
    for tag in $(docker images --format '{{.Repository}}:{{.Tag}}' "${img}" | awk -F: '{print $2}' | grep -v '^<none>$' || true); do
      if [ "${tag}" = "latest" ]; then
        continue
      fi
      if ! printf '%s\n' "${keep_tags}" | grep -qx "${tag}"; then
        log "Pruning old release image ${img}:${tag}"
        docker image rm "${img}:${tag}" >/dev/null 2>&1 || true
      fi
    done
  done
}
