#!/bin/bash
# Oracle Cloud — Scraper Only Deploy
# Frontend is on Vercel. This machine ONLY runs the scraper.
set -e

echo "=== SFC LeadEngine — Oracle Scraper Deploy ==="

# 1. System
sudo apt-get update -y && sudo apt-get upgrade -y
sudo apt-get install -y git curl build-essential

# 2. Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# 3. Global tools
sudo npm install -g pm2 tsx

# 4. Playwright system dependencies
sudo apt-get install -y \
  libnspr4 libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 \
  libdbus-1-3 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 \
  libxrandr2 libgbm1 libasound2 libpango-1.0-0 libpangocairo-1.0-0 \
  libgtk-3-0 libx11-xcb1 libxss1 fonts-liberation

# 5. Clone repo
git clone https://github.com/Faraz-18/SFC-LeadEngine-v1.0.0.git /home/ubuntu/sfc-leadengine
cd /home/ubuntu/sfc-leadengine

# 6. Add swap (critical for 1GB RAM)
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
echo "Swap enabled: $(free -h | grep Swap)"

# 7. Install packages
npm install

# 8. Install Playwright Chromium
npx playwright install chromium

# 9. Create .env.local — EDIT THIS with your real keys
cat > .env.local << 'ENVEOF'
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
SCRAPER_DELAY_MIN=2000
SCRAPER_DELAY_MAX=5000
SCRAPER_BATCH_SIZE=100
SCRAPER_CRON_INTERVAL=0 */4 * * *
ENVEOF

echo ""
echo "IMPORTANT: Edit /home/ubuntu/sfc-leadengine/.env.local with your Supabase keys!"
echo "Then run: pm2 start ecosystem.scraper.js && pm2 save && pm2 startup"
