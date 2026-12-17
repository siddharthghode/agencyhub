#!/usr/bin/env bash
# Roll back CloudNotify application containers to a previously deployed Git commit SHA
# using retained Docker images. Never removes database volumes or auto-reverts DB schemas.
# Usage: scripts/rollback.sh [target_short_or_full_sha]

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/_deploy_common.sh
source "${SCRIPT_DIR}/_deploy_common.sh"

cd "${APP_DIR}"
require_env_file

[ -f "${HISTORY_FILE}" ] || die "No deployment history found at ${HISTORY_FILE}."

CURRENT_SHORT="$(git rev-parse --short=7 HEAD)"
TARGET_ARG="${1:-}"

if [ -n "${TARGET_ARG}" ]; then
  TARGET_LINE="$(awk -F'\t' -v t="${TARGET_ARG}" '$2 == t || $3 == t {line=$0} END {print line}' "${HISTORY_FILE}")"
  [ -n "${TARGET_LINE}" ] || die "Target SHA '${TARGET_ARG}' not found in ${HISTORY_FILE}."
else
  TARGET_LINE="$(awk -F'\t' -v cur="${CURRENT_SHORT}" '$3 != cur {line=$0} END {print line}' "${HISTORY_FILE}")"
  [ -n "${TARGET_LINE}" ] || die "No previous release found in ${HISTORY_FILE} to roll back to."
fi

TARGET_FULL_SHA="$(printf '%s' "${TARGET_LINE}" | awk -F'\t' '{print $2}')"
TARGET_SHORT_SHA="$(printf '%s' "${TARGET_LINE}" | awk -F'\t' '{print $3}')"
export IMAGE_TAG="${TARGET_SHORT_SHA}"

PROXY_SVC="$(edge_proxy_service)"
log "Preparing rollback from ${CURRENT_SHORT} to ${TARGET_FULL_SHA} (IMAGE_TAG=${IMAGE_TAG}, proxy=${PROXY_SVC})..."

for img in cloudnotify-backend cloudnotify-frontend "cloudnotify-${PROXY_SVC}"; do
  if ! docker image inspect "${img}:${IMAGE_TAG}" >/dev/null 2>&1; then
    die "Retained image ${img}:${IMAGE_TAG} not found locally on EC2."
  fi
done

git fetch --prune origin || true
git checkout --detach "${TARGET_FULL_SHA}"

dc config --quiet
update_env_image_tag "${IMAGE_TAG}"

log "Ensuring PostgreSQL and Redis remain untouched and healthy..."
dc up -d --no-recreate db redis
wait_for_postgres
wait_for_redis

log "Recreating application services from retained ${IMAGE_TAG} images (no DB schema rollback)..."
dc up -d --no-deps --no-build backend celery-worker frontend "${PROXY_SVC}"

verify_stack_health
record_release_history "${TARGET_FULL_SHA}" "${TARGET_SHORT_SHA}" "rollback"

log "Rollback complete: running ${TARGET_FULL_SHA} (${IMAGE_TAG})."
