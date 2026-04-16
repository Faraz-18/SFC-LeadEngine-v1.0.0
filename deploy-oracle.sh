#!/bin/bash
# Oracle Cloud — Scraper Only Deploy
# VM: VM.Standard3.Flex | 16GB RAM | Mumbai AP-MUMBAI-1-AD-1
# Frontend is on Vercel. This machine ONLY runs the scraper.
set -e

echo "=== SFC LeadEngine — Oracle Scraper Deploy (16GB VM) ==="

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

# 6. Make logs directory
mkdir -p /home/ubuntu/sfc-leadengine/logs

# 7. Install packages
npm install

# 8. Install Playwright Chromium
npx playwright install chromium

# 9. Create .env.local — EDIT THIS with your real keys
cat > .env.local << 'ENVEOF'
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
SCRAPER_DELAY_MIN=1000
SCRAPER_DELAY_MAX=3000
SCRAPER_BATCH_SIZE=200
SCRAPER_CRON_INTERVAL=0 */2 * * *
ENVEOF

echo ""
echo "==================================================="
echo "IMPORTANT: Edit .env.local with your Supabase keys:"
echo "  nano /home/ubuntu/sfc-leadengine/.env.local"
echo ""
echo "Then start the scraper:"
echo "  pm2 start ecosystem.scraper.js"
echo "  pm2 save"
echo "  pm2 startup  (run the command it prints)"
echo "==================================================="
