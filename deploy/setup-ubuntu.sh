#!/usr/bin/env bash
# ==============================================================================
# TripReflow — Ubuntu EC2 Provisioning Script (Idempotent & Non-Destructive)
# ==============================================================================
# Installs system dependencies, Node.js 22 LTS, PM2, Nginx, and Certbot, and
# prepares /var/www/tripreflow without touching existing apps, Nginx sites,
# TLS certificates, or firewall rules. Never exposes port 3001 publicly.
#
# Usage:
#   chmod +x deploy/setup-ubuntu.sh
#   sudo ./deploy/setup-ubuntu.sh
# ==============================================================================

set -euo pipefail

APP_DIR="/var/www/tripreflow"
MIN_DISK_MB=2500
RECOMMENDED_MEM_PLUS_SWAP_MB=2000

if [[ "${EUID}" -ne 0 ]]; then
  echo "[ERROR] Please run setup-ubuntu.sh with sudo: sudo ./deploy/setup-ubuntu.sh" >&2
  exit 1
fi

DEPLOY_USER="${SUDO_USER:-ubuntu}"
if ! id "${DEPLOY_USER}" >/dev/null 2>&1; then
  DEPLOY_USER="$(whoami)"
fi
DEPLOY_GROUP="$(id -gn "${DEPLOY_USER}")"

echo "==> [1/6] Checking Ubuntu system memory, swap, and available disk..."
TOTAL_RAM_MB="$(awk '/MemTotal/ { printf "%d", $2 / 1024 }' /proc/meminfo)"
TOTAL_SWAP_MB="$(awk '/SwapTotal/ { printf "%d", $2 / 1024 }' /proc/meminfo)"
AVAIL_DISK_MB="$(df -Pm / | awk 'NR==2 { print $4 }')"
COMBINED_MEM_MB="$((TOTAL_RAM_MB + TOTAL_SWAP_MB))"

echo "    Detected RAM: ${TOTAL_RAM_MB} MB | Swap: ${TOTAL_SWAP_MB} MB | Free Disk (/): ${AVAIL_DISK_MB} MB"

if (( AVAIL_DISK_MB < MIN_DISK_MB )); then
  echo "[ERROR] Insufficient free disk space (${AVAIL_DISK_MB} MB < ${MIN_DISK_MB} MB required)." >&2
  exit 1
fi

if (( COMBINED_MEM_MB < RECOMMENDED_MEM_PLUS_SWAP_MB )); then
  echo "[WARN] Total RAM + Swap is ${COMBINED_MEM_MB} MB (< ${RECOMMENDED_MEM_PLUS_SWAP_MB} MB recommended for 'next build')."
  echo "       On 1 GB EC2 instances (t2.micro/t3.micro), consider adding a 2 GB swapfile before building."
  echo "       See docs/EC2_DEPLOYMENT.md Section 2 for safe swap instructions."
fi

echo "==> [2/6] Installing required Ubuntu packages (git, curl, nginx, certbot)..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends \
  ca-certificates \
  curl \
  gnupg \
  git \
  nginx \
  certbot \
  python3-certbot-nginx \
  build-essential

echo "==> [3/6] Verifying Node.js 22 LTS installation..."
NEED_NODE_INSTALL=true
if command -v node >/dev/null 2>&1; then
  NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
  if [[ "${NODE_MAJOR}" == "22" ]]; then
    NEED_NODE_INSTALL=false
    echo "    Node.js $(node -v) already installed."
  else
    echo "    Existing Node.js $(node -v) detected; upgrading to Node.js 22 LTS..."
  fi
fi

if [[ "${NEED_NODE_INSTALL}" == "true" ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
  echo "    Installed Node.js $(node -v) and npm $(npm -v)."
fi

echo "==> [4/6] Verifying PM2 process manager..."
if command -v pm2 >/dev/null 2>&1; then
  echo "    PM2 $(pm2 -v) already installed."
else
  npm install -g pm2
  echo "    Installed PM2 $(pm2 -v)."
fi

echo "==> [5/6] Preparing application directory ${APP_DIR} for user ${DEPLOY_USER}..."
mkdir -p "${APP_DIR}"
chown -R "${DEPLOY_USER}:${DEPLOY_GROUP}" "${APP_DIR}"

echo "==> [6/6] Ensuring Nginx service is enabled and running..."
systemctl enable nginx
systemctl start nginx

echo ""
echo "=============================================================================="
echo " TripReflow Ubuntu EC2 environment is ready."
echo " - App directory: ${APP_DIR} (owner: ${DEPLOY_USER})"
echo " - Node.js:       $(node -v)"
echo " - npm:           $(npm -v)"
echo " - PM2:           $(pm2 -v)"
echo " - Port 3001:     Internal loopback only (127.0.0.1:3001 — not exposed publicly)"
echo ""
echo " Next steps:"
echo "   1. Clone repo (if not cloned): git clone https://github.com/VedantDevTech/TripReflow.git ${APP_DIR}"
echo "   2. Run initial deploy:         cd ${APP_DIR} && ./deploy/deploy.sh"
echo "=============================================================================="
