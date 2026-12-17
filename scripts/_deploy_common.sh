#!/usr/bin/env bash
# Shared deployment and rollback helpers for CloudNotify EC2 production stack.
# Sourced by scripts/deploy.sh and scripts/rollback.sh.

set -euo pipefail

APP_DIR="${APP_DIR:-/home/ubuntu/cloudnotify}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
CADDY_COMPOSE_FILE="${CADDY_COMPOSE_FILE:-docker-compose.caddy.yml}"
HISTORY_FILE="${APP_DIR}/.deploy_history"
RETAIN_RELEASES="${RETAIN_RELEASES:-3}"

log() {
  printf '[%s] %s\n' "$(date -u +'%Y-%m-%dT%H:%M:%SZ')" "$*"
}

die() {
  printf '[%s] ERROR: %s\n' "$(date -u +'%Y-%m-%dT%H:%M:%SZ')" "$*" >&2
  exit 1
}

read_env_var() {
  local key="$1"
  local default_val="${2:-}"
  local val=""
  if [ -f "${APP_DIR}/.env" ]; then
    val="$(grep -E "^${key}=" "${APP_DIR}/.env" | tail -n 1 | cut -d= -f2- || true)"
  fi
  printf '%s' "${val:-$default_val}"
}

use_caddy_proxy() {
  if [ "${USE_CADDY:-auto}" = "true" ]; then
    return 0
  fi
  if [ "${USE_CADDY:-auto}" = "false" ]; then
    return 1
  fi
  if [ -f "${APP_DIR}/${CADDY_COMPOSE_FILE}" ] && {
    docker ps --format '{{.Names}}' 2>/dev/null | grep -q 'caddy' ||
    [ "$(read_env_var DJANGO_TLS_ENABLED False)" = "True" ] ||
    [ "$(read_env_var DJANGO_TLS_ENABLED false)" = "true" ];
  }; then
    return 0
  fi
  return 1
}

edge_proxy_service() {
  if use_caddy_proxy; then
    printf 'caddy'
  else
    printf 'nginx'
  fi
}

dc() {
  local compose_args=(-f "${COMPOSE_FILE}")
  if use_caddy_proxy; then
    compose_args+=(-f "${CADDY_COMPOSE_FILE}")
  fi
  IMAGE_TAG="${IMAGE_TAG:-latest}" docker compose "${compose_args[@]}" "$@"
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
  local db_user db_name attempt
  db_user="$(read_env_var POSTGRES_USER cloudnotify_user)"
  db_name="$(read_env_var POSTGRES_DB cloudnotify)"
  for attempt in $(seq 1 20); do
    if dc exec -T db pg_isready -U "${db_user}" -d "${db_name}" >/dev/null 2>&1; then
      log "PostgreSQL is ready (${db_name})."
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
  local proxy_svc svc
  proxy_svc="$(edge_proxy_service)"
  for svc in db redis backend celery-worker frontend "${proxy_svc}"; do
    wait_for_service_health "${svc}"
  done

  local proxy_health api_health
  if [ "${proxy_svc}" = "caddy" ]; then
    proxy_health="$(dc exec -T caddy wget -q -O - http://127.0.0.1/caddy-health)"
    [ "${proxy_health}" = "healthy" ] || die "Unexpected /caddy-health response: ${proxy_health}"
    dc exec -T caddy wget -q -O /dev/null http://127.0.0.1/ || die "Frontend HTTP check via Caddy failed."
  else
    proxy_health="$(dc exec -T nginx wget -q -O - http://127.0.0.1:8080/nginx-health)"
    [ "${proxy_health}" = "healthy" ] || die "Unexpected /nginx-health response: ${proxy_health}"
    dc exec -T nginx wget -q -O /dev/null http://127.0.0.1:8080/ || die "Frontend HTTP check via Nginx failed."
  fi

  api_health="$(dc exec -T backend python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/api/health/', timeout=5).read().decode())")"
  echo "${api_health}" | grep -q '"status":"healthy"' || die "API health check failed: ${api_health}"
  echo "${api_health}" | grep -q '"database":"connected"' || die "Database connectivity check failed: ${api_health}"
  echo "${api_health}" | grep -q '"redis":"connected"' || die "Redis connectivity check failed: ${api_health}"

  local ws_status
  ws_status="$(dc exec -T backend python -c "import socket
with socket.create_connection(('127.0.0.1', 8000), timeout=5) as sock:
    sock.sendall(
        b'GET /ws/notifications/ HTTP/1.1\r\n'
        b'Host: 127.0.0.1:8000\r\n'
        b'Upgrade: websocket\r\n'
        b'Connection: Upgrade\r\n'
        b'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n'
        b'Sec-WebSocket-Version: 13\r\n\r\n'
    )
    line = sock.recv(256).decode('ascii', errors='replace').splitlines()[0]
print(line.split()[1])
")"
  [ "${ws_status}" = "101" ] || [ "${ws_status}" = "403" ] || die "ASGI WebSocket route check failed: status=${ws_status}"

  log "Health verification passed (${proxy_svc}): ${api_health}"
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

  for img in cloudnotify-backend cloudnotify-frontend cloudnotify-nginx cloudnotify-caddy; do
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
