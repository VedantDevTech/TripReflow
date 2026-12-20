# TripReflow — AWS EC2 Ubuntu Production Deployment Runbook

This runbook documents exact, repeatable commands to deploy **TripReflow** to an Ubuntu Linux **AWS EC2** instance behind **Nginx**, **PM2**, and **Certbot HTTPS** on the official production domain:

- **Production Homepage:** `https://tripreflow.vedantai.me`
- **Hackathon Judge Guest Demo:** `https://tripreflow.vedantai.me/demo`
- **Health Endpoint:** `https://tripreflow.vedantai.me/api/health`
- **Internal Loopback Upstream:** `http://127.0.0.1:3001` (never exposed publicly)
- **Application Directory:** `/var/www/tripreflow`
- **PM2 Process Name:** `tripreflow`

---

## 1. AWS EC2 Prerequisites & Network Security

1. **Recommended Instance Sizing:**
   - **OS:** Ubuntu Server 24.04 LTS or 22.04 LTS (`x86_64` or `arm64`)
   - **Instance Type:** `t3.small` / `t3.medium` (2–4 GB RAM recommended for `next build`), or `t2.micro` / `t3.micro` with a **2 GB swap file** enabled (see Section 2).
   - **Root EBS Storage:** Minimum `16 GB` `gp3` (`>= 2.5 GB` free disk required).
2. **EC2 Security Group Inbound Rules (Strict Port Isolation):**
   - `TCP 22` (SSH) — Restricted to administrator IP
   - `TCP 80` (HTTP) — `0.0.0.0/0`, `::/0` (required for HTTP→HTTPS redirect & Let's Encrypt ACME HTTP-01 challenge)
   - `TCP 443` (HTTPS) — `0.0.0.0/0`, `::/0`
   - **Do NOT open TCP `3001` or `3000`** in Security Groups or UFW. TripReflow binds strictly to `127.0.0.1:3001` in `ecosystem.config.cjs`, leaving port `3000` untouched for any co-located services.
3. **DNS Configuration (`vedantai.me`):**
   - Create an `A` record for `tripreflow.vedantai.me` pointing to your EC2 Elastic IPv4 address.
   - Verify DNS propagation before running Certbot:
     ```bash
     dig +short tripreflow.vedantai.me
     ```

---

## 2. Optional Swap Setup (Recommended Only on 1 GB RAM `t2.micro` / `t3.micro`)

If `free -m` reports `< 2000 MB` combined RAM + swap, add a 2 GB swapfile once before running `next build`:

```bash
if [ ! -f /swapfile ]; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
fi
free -m
```

---

## 3. Initial Server Provisioning & First Deployment

SSH into your Ubuntu EC2 instance and execute:

```bash
# 1. Clone TripReflow into a temporary bootstrap folder or directly after creating /var/www/tripreflow
sudo mkdir -p /var/www/tripreflow
sudo chown -R "$USER":"$(id -gn)" /var/www/tripreflow
git clone https://github.com/VedantDevTech/TripReflow.git /var/www/tripreflow
cd /var/www/tripreflow

# 2. Make deployment scripts executable
chmod +x deploy/setup-ubuntu.sh deploy/deploy.sh deploy/update.sh deploy/rollback.sh

# 3. Install Node.js 22 LTS, PM2, Nginx, and Certbot (idempotent & non-destructive)
sudo ./deploy/setup-ubuntu.sh

# 4. Create your production environment file from template
cp .env.production.example .env.production
chmod 600 .env.production
# (Optional) Edit .env.production if configuring Cognito or DynamoDB;
# Guest Demo (/demo) and live Open-Meteo weather work immediately as-is:
# nano .env.production

# 5. Build, start PM2 on 127.0.0.1:3001, configure Nginx, and verify /api/health
./deploy/deploy.sh
```

---

## 4. Enable Automatic PM2 Startup Across Reboots

Register PM2 with `systemd` once so `tripreflow` restarts automatically if the EC2 instance reboots:

```bash
pm2 startup systemd
# Copy and run the exact `sudo env PATH=... pm2 startup systemd -u ...` command printed above, then save:
pm2 save
```

---

## 5. Enable HTTPS with Certbot (Let's Encrypt)

Once `tripreflow.vedantai.me` resolves to your EC2 Elastic IP and HTTP port `80` is reachable:

```bash
sudo certbot --nginx -d tripreflow.vedantai.me
```

Verify automatic certificate renewal timer:

```bash
sudo systemctl status certbot.timer
sudo certbot renew --dry-run
```

> **Idempotency Safeguard:** `deploy/deploy.sh` detects Certbot's `ssl_certificate` directives inside `/etc/nginx/sites-available/tripreflow.conf` and automatically preserves your HTTPS configuration on subsequent runs.

---

## 6. Post-Deployment Verification Commands

Run these checks on EC2 (and from your browser) to confirm full readiness:

```bash
# 1. Internal loopback health check
curl -i http://127.0.0.1:3001/api/health

# 2. Public HTTPS checks
curl -i https://tripreflow.vedantai.me/api/health
curl -I https://tripreflow.vedantai.me
curl -I https://tripreflow.vedantai.me/demo

# 3. Live Open-Meteo weather proxy check (Pune Junction)
curl -s "https://tripreflow.vedantai.me/api/weather?lat=18.5289&lon=73.8744&name=Pune+Junction" | head -c 300

# 4. Inspect PM2 process status & logs
pm2 status tripreflow
pm2 logs tripreflow --lines 50
```

---

## 7. Zero-Overwrite Future Updates & Instant Rollback

### Safe Production Update (`deploy/update.sh`)
Automatically records the current working commit SHA to `.last_good_commit`, fast-forwards `main`, runs `npm ci` and `npm run build`, reloads PM2, and verifies `/api/health`:

```bash
cd /var/www/tripreflow
chmod +x deploy/update.sh deploy/rollback.sh
./deploy/update.sh
```

### Instant Rollback (`deploy/rollback.sh`)
Restores the previous working commit recorded in `.last_good_commit` (or any explicit commit SHA), rebuilds, reloads PM2, and verifies `/api/health`:

```bash
cd /var/www/tripreflow
# Roll back to the last verified commit automatically:
./deploy/rollback.sh

# Or roll back to a specific Git commit hash:
./deploy/rollback.sh f2e987f
```

---

## 8. Safety Guarantees Built Into `deploy/*`

- **Port Isolation:** Binds Next.js exclusively to `127.0.0.1:3001` — never touches port `3000` and never exposes `3001` to the public internet.
- **Co-Tenancy Safe:** Never deletes `/etc/nginx/sites-enabled/default` or modifies any other `/var/www/*` directory or Nginx virtual host.
- **Secret Safe:** Never overwrites an existing `.env.production` or `.env.local` file, and `/api/health` never echoes environment variables.
- **TLS Safe:** Never overwrites Certbot-managed SSL blocks in `/etc/nginx/sites-available/tripreflow.conf`.
