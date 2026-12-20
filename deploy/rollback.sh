#!/usr/bin/env bash
# ==============================================================================
# TripReflow — Production Rollback Script
# ==============================================================================
# Restores /var/www/tripreflow to a previous working commit (either passed as
# an argument or read from .last_good_commit), rebuilds, reloads PM2, and
# verifies /api/health.
#
# Usage:
#   cd /var/www/tripreflow && ./deploy/rollback.sh
#   cd /var/www/tripreflow && ./deploy/rollback.sh <commit-sha>
# ==============================================================================

set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/tripreflow}"
PM2_APP_NAME="tripreflow"
HEALTH_URL="http://127.0.0.1:3001/api/health"
TARGET_COMMIT="${1:-}"

if [[ ! -d "${APP_DIR}/.git" ]]; then
  echo "[ERROR] ${APP_DIR} is not a Git repository." >&2
  exit 1
fi

cd "${APP_DIR}"

if [[ -z "${TARGET_COMMIT}" ]]; then
  if [[ -f "${APP_DIR}/.last_good_commit" ]]; then
    TARGET_COMMIT="$(tr -d '[:space:]' < "${APP_DIR}/.last_good_commit")"
  else
    echo "[ERROR] No target commit provided and .last_good_commit not found." >&2
    echo "        Usage: ./deploy/rollback.sh <commit-sha>" >&2
    exit 1
  fi
fi

if ! git cat-file -e "${TARGET_COMMIT}^{commit}" 2>/dev/null; then
  echo "[ERROR] Commit '${TARGET_COMMIT}' does not exist in local Git history." >&2
  exit 1
fi

CURRENT_COMMIT="$(git rev-parse HEAD)"
echo "==> Rolling back TripReflow from ${CURRENT_COMMIT:0:7} to ${TARGET_COMMIT:0:7}..."

git checkout "${TARGET_COMMIT}"

echo "==> Reinstalling exact dependencies and rebuilding..."
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=1536}"
npm ci --include=dev
npm run build

echo "==> Reloading PM2 process '${PM2_APP_NAME}'..."
pm2 startOrReload "${APP_DIR}/ecosystem.config.cjs" --update-env
pm2 save

echo "==> Verifying health (${HEALTH_URL})..."
HEALTH_OK=false
for attempt in $(seq 1 15); do
  if RESPONSE="$(curl -fsS --max-time 5 "${HEALTH_URL}" 2>/dev/null)"; then
    echo "    Rollback health check passed on attempt ${attempt}: ${RESPONSE}"
    HEALTH_OK=true
    break
  fi
  sleep 2
done

if [[ "${HEALTH_OK}" != "true" ]]; then
  echo "[ERROR] Rollback build started, but ${HEALTH_URL} did not respond. Check: pm2 logs ${PM2_APP_NAME}" >&2
  exit 1
fi

echo "==> Rollback to ${TARGET_COMMIT} succeeded."
