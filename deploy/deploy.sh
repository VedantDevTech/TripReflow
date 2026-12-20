#!/usr/bin/env bash
# ==============================================================================
# TripReflow — Initial Production Deployment Script (Idempotent & Safe)
# ==============================================================================
# Performs resource checks, clones/verifies repository in /var/www/tripreflow,
# preserves existing .env files, installs production dependencies (npm ci),
# builds Next.js, starts/reloads PM2 ('tripreflow' on 127.0.0.1:3001),
# configures Nginx for tripreflow.vedantai.me without touching unrelated sites
# or overwriting Certbot TLS blocks, and verifies /api/health.
#
# Usage:
#   chmod +x deploy/deploy.sh
#   ./deploy/deploy.sh
# ==============================================================================

set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/tripreflow}"
REPO_URL="https://github.com/VedantDevTech/TripReflow.git"
BRANCH="main"
PM2_APP_NAME="tripreflow"
HEALTH_URL="http://127.0.0.1:3001/api/health"
NGINX_AVAIL="/etc/nginx/sites-available/tripreflow.conf"
NGINX_ENABLED="/etc/nginx/sites-enabled/tripreflow.conf"
FORCE_NGINX="${1:-}"
MIN_DISK_MB=2000

echo "==> [1/8] Checking available RAM and disk space..."
FREE_MEM_MB="$(awk '/MemAvailable/ { printf "%d", $2 / 1024 }' /proc/meminfo)"
SWAP_FREE_MB="$(awk '/SwapFree/ { printf "%d", $2 / 1024 }' /proc/meminfo)"
AVAIL_DISK_MB="$(df -Pm "${APP_DIR%/*}" | awk 'NR==2 { print $4 }')"

echo "    Available Memory: ${FREE_MEM_MB} MB | Free Swap: ${SWAP_FREE_MB} MB | Free Disk: ${AVAIL_DISK_MB} MB"
if (( AVAIL_DISK_MB < MIN_DISK_MB )); then
  echo "[ERROR] Insufficient free disk space (${AVAIL_DISK_MB} MB < ${MIN_DISK_MB} MB required)." >&2
  exit 1
fi

echo "==> [2/8] Preparing repository in ${APP_DIR}..."
mkdir -p "${APP_DIR}"
if [[ ! -d "${APP_DIR}/.git" ]]; then
  if [[ -z "$(ls -A "${APP_DIR}")" ]]; then
    git clone --branch "${BRANCH}" "${REPO_URL}" "${APP_DIR}"
  else
    echo "[ERROR] ${APP_DIR} is non-empty and is not a Git repository. Refusing to overwrite." >&2
    exit 1
  fi
fi

cd "${APP_DIR}"
git fetch origin "${BRANCH}"
git checkout "${BRANCH}"
git merge --ff-only "origin/${BRANCH}"

CURRENT_COMMIT="$(git rev-parse HEAD)"
echo "${CURRENT_COMMIT}" > "${APP_DIR}/.last_good_commit"
echo "    Checked out commit: ${CURRENT_COMMIT}"

echo "==> [3/8] Verifying production environment file (never overwriting existing secrets)..."
if [[ -f "${APP_DIR}/.env.production" ]]; then
  echo "    Preserving existing ${APP_DIR}/.env.production"
elif [[ -f "${APP_DIR}/.env.local" ]]; then
  echo "    Preserving existing ${APP_DIR}/.env.local"
else
  cp "${APP_DIR}/.env.production.example" "${APP_DIR}/.env.production"
  chmod 600 "${APP_DIR}/.env.production"
  echo "    Created ${APP_DIR}/.env.production from .env.production.example (Guest Demo & Open-Meteo ready)."
fi

echo "==> [4/8] Installing exact production dependencies (npm ci)..."
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=1536}"
npm ci --include=dev

echo "==> [5/8] Running Next.js production build..."
npm run build

echo "==> [6/8] Starting / reloading PM2 application '${PM2_APP_NAME}' on 127.0.0.1:3001..."
pm2 startOrReload "${APP_DIR}/ecosystem.config.cjs" --update-env
pm2 save

echo "==> [7/8] Configuring Nginx virtual host for tripreflow.vedantai.me..."
if [[ -f "${NGINX_AVAIL}" ]] && grep -q "ssl_certificate" "${NGINX_AVAIL}" && [[ "${FORCE_NGINX}" != "--force-nginx" ]]; then
  echo "    Existing TLS/Certbot config detected in ${NGINX_AVAIL}; preserving certificates."
else
  sudo cp "${APP_DIR}/deploy/nginx/tripreflow.conf" "${NGINX_AVAIL}"
  echo "    Installed ${NGINX_AVAIL}"
fi

if [[ ! -L "${NGINX_ENABLED}" ]]; then
  sudo ln -s "${NGINX_AVAIL}" "${NGINX_ENABLED}"
  echo "    Enabled site symlink ${NGINX_ENABLED}"
fi

sudo nginx -t
sudo systemctl reload nginx

echo "==> [8/8] Verifying internal application health (${HEALTH_URL})..."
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
  echo "[ERROR] Application failed health check at ${HEALTH_URL}. Inspect logs via: pm2 logs ${PM2_APP_NAME}" >&2
  exit 1
fi

echo ""
echo "=============================================================================="
echo " TripReflow deployed successfully!"
echo " - Commit:        ${CURRENT_COMMIT}"
echo " - Internal App:  http://127.0.0.1:3001 (loopback only)"
echo " - Public Domain: https://tripreflow.vedantai.me"
echo " - Guest Demo:    https://tripreflow.vedantai.me/demo"
echo ""
echo " IMPORTANT — Post-Deploy Checklist:"
echo " 1. Enable automatic PM2 boot startup (run once if not yet configured):"
echo "      pm2 startup systemd"
echo "    (Copy and execute the sudo command printed by PM2, then run: pm2 save)"
echo ""
echo " 2. Issue free Let's Encrypt HTTPS certificate via Certbot (once DNS points to EC2):"
echo "      sudo certbot --nginx -d tripreflow.vedantai.me"
echo "=============================================================================="
