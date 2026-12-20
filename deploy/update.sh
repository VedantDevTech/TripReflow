#!/usr/bin/env bash
# ==============================================================================
# TripReflow — Safe Production Update Script
# ==============================================================================
# Records the current working commit for instant rollback, fetches latest main,
# runs npm ci + npm run build, reloads PM2, and verifies /api/health.
# Never overwrites .env files, Nginx configs, or TLS certificates.
#
# Usage:
#   cd /var/www/tripreflow && ./deploy/update.sh
# ==============================================================================

set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/tripreflow}"
BRANCH="main"
PM2_APP_NAME="tripreflow"
HEALTH_URL="http://127.0.0.1:3001/api/health"
MIN_DISK_MB=1500

if [[ ! -d "${APP_DIR}/.git" ]]; then
  echo "[ERROR] ${APP_DIR} is not a Git repository. Run ./deploy/deploy.sh first." >&2
  exit 1
fi

cd "${APP_DIR}"

AVAIL_DISK_MB="$(df -Pm "${APP_DIR}" | awk 'NR==2 { print $4 }')"
if (( AVAIL_DISK_MB < MIN_DISK_MB )); then
  echo "[ERROR] Insufficient free disk space (${AVAIL_DISK_MB} MB < ${MIN_DISK_MB} MB required)." >&2
  exit 1
fi

PREVIOUS_COMMIT="$(git rev-parse HEAD)"
echo "${PREVIOUS_COMMIT}" > "${APP_DIR}/.last_good_commit"
echo "==> Saved rollback checkpoint: ${PREVIOUS_COMMIT}"

echo "==> Fetching latest commits from origin/${BRANCH}..."
git fetch origin "${BRANCH}"
git checkout "${BRANCH}"
git merge --ff-only "origin/${BRANCH}"

NEW_COMMIT="$(git rev-parse HEAD)"
if [[ "${NEW_COMMIT}" == "${PREVIOUS_COMMIT}" ]]; then
  echo "    Already at latest commit (${NEW_COMMIT}). Re-verifying build and PM2..."
else
  echo "    Updated ${PREVIOUS_COMMIT:0:7} -> ${NEW_COMMIT:0:7}"
fi

echo "==> Installing dependencies (npm ci) and building production bundle..."
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=1536}"
npm ci --include=dev
npm run build

echo "==> Reloading PM2 process '${PM2_APP_NAME}'..."
pm2 startOrReload "${APP_DIR}/ecosystem.config.cjs" --update-env
pm2 save

echo "==> Verifying application health (${HEALTH_URL})..."
HEALTH_OK=false
for attempt in $(seq 1 15); do
  if RESPONSE="$(curl -fsS --max-time 5 "${HEALTH_URL}" 2>/dev/null)"; then
    echo "    Health check passed on attempt ${attempt}: ${RESPONSE}"
    HEALTH_OK=true
    break
  fi
  sleep 2
done

if [[ "${HEALTH_OK}" != "true" ]]; then
  echo "[ERROR] Update failed health check! Run './deploy/rollback.sh' to restore ${PREVIOUS_COMMIT}." >&2
  exit 1
fi

echo "==> Update complete and verified at commit ${NEW_COMMIT}."
