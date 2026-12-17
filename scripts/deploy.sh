#!/usr/bin/env bash
# Deploy a specific Git revision of CloudNotify on the EC2 host without touching persistent volumes.
# Usage: scripts/deploy.sh <git_commit_or_ref>

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/_deploy_common.sh
source "${SCRIPT_DIR}/_deploy_common.sh"

TARGET_REF="${1:-}"
if [ -z "${TARGET_REF}" ]; then
  die "Usage: $0 <git_commit_or_ref>"
fi

cd "${APP_DIR}"
require_env_file

log "Fetching target revision ${TARGET_REF}..."
git fetch --prune origin
git checkout --detach "${TARGET_REF}"

FULL_SHA="$(git rev-parse HEAD)"
SHORT_SHA="$(git rev-parse --short=7 HEAD)"
export IMAGE_TAG="${SHORT_SHA}"

PROXY_SVC="$(edge_proxy_service)"
log "Checked out commit ${FULL_SHA} (IMAGE_TAG=${IMAGE_TAG}, proxy=${PROXY_SVC})."

log "Validating Docker Compose configuration..."
dc config --quiet

if [ "${USE_GHCR:-false}" = "true" ]; then
  log "Pulling prebuilt images for tag ${IMAGE_TAG} from GHCR..."
  dc pull backend frontend "${PROXY_SVC}"
else
  log "Building production images with Docker layer caching (tag ${IMAGE_TAG})..."
  dc build backend frontend "${PROXY_SVC}"
fi

update_env_image_tag "${IMAGE_TAG}"

log "Ensuring PostgreSQL and Redis services are running without altering volumes..."
dc up -d --no-recreate db redis
wait_for_postgres
wait_for_redis

log "Applying Django database migrations safely..."
dc run --rm --no-deps -e DJANGO_COLLECTSTATIC=false backend python manage.py migrate --noinput

log "Recreating application services (backend, celery-worker, frontend, ${PROXY_SVC})..."
dc up -d --no-deps --no-build backend celery-worker frontend "${PROXY_SVC}"

log "Collecting Django static files..."
dc exec -T backend python manage.py collectstatic --noinput

verify_stack_health
record_release_history "${FULL_SHA}" "${SHORT_SHA}" "deploy"
prune_old_release_images

log "Deployment complete: ${FULL_SHA} (${IMAGE_TAG})."
