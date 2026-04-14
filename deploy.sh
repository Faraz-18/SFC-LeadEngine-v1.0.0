#!/bin/bash
# ============================================================
# SFC LeadEngine — Oracle Cloud Ubuntu Deployment Script
# Run this once on a fresh Ubuntu 22.04 instance
# ============================================================
set -e

APP_DIR="/home/ubuntu/sfc-leadengine"
echo "=== SFC LeadEngine Deployment ==="

# ── 1. System update ─────────────────────────────────────────
echo "[1/9] Updating system..."
sudo apt-get update -y && sudo apt-get upgrade -y
sudo apt-get install -y git curl wget build-essential unzip

# ── 2. Node.js 20 ────────────────────────────────────────────
echo "[2/9] Installing Node.js 20..."
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
node --version
npm --version

# ── 3. Global tools ──────────────────────────────────────────
echo "[3/9] Installing global tools..."
sudo npm install -g pm2 tsx typescript

# ── 4. Playwright system dependencies ────────────────────────
echo "[4/9] Installing Playwright dependencies..."
sudo apt-get install -y \
  libnspr4 libnss3 libatk1.0-0 libatk-bridge2.0-0 \
  libcups2 libdrm2 libdbus-1-3 libxkbcommon0 libxcomposite1 \
  libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2 \
  libpango-1.0-0 libpangocairo-1.0-0 libgdk-pixbuf2.0-0 \
  libgtk-3-0 libx11-xcb1 libxss1 fonts-liberation

# ── 5. Clone / pull project ──────────────────────────────────
echo "[5/9] Setting up project directory..."
if [ -d "$APP_DIR" ]; then
  echo "Directory exists, pulling latest..."
  cd "$APP_DIR" && git pull
else
  echo "Cloning project..."
  git clone https://github.com/your-org/sfc-leadengine.git "$APP_DIR"
fi
cd "$APP_DIR"

# ── 6. Install npm packages ───────────────────────────────────
echo "[6/9] Installing npm packages..."
npm install --production=false

# ── 7. Install Playwright browsers ───────────────────────────
echo "[7/9] Installing Playwright Chromium..."
npx playwright install chromium

# ── 8. Build Next.js ─────────────────────────────────────────
echo "[8/9] Building Next.js..."
if [ ! -f ".env.local" ]; then
  echo "ERROR: .env.local not found!"
  echo "Copy .env.example to .env.local and fill in your Supabase credentials."
  exit 1
fi
npm run build

# ── 9. Start with PM2 ────────────────────────────────────────
echo "[9/9] Starting with PM2..."
mkdir -p logs
pm2 delete all 2>/dev/null || true
pm2 start ecosystem.config.js
pm2 save
pm2 startup systemd -u ubuntu --hp /home/ubuntu | tail -1 | sudo bash

echo ""
echo "=== Deployment complete! ==="
echo "Frontend : http://$(curl -s ifconfig.me):3000"
echo "PM2 status: pm2 status"
echo "Logs     : pm2 logs"
echo ""
