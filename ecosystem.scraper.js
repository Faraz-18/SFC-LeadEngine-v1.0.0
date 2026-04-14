// PM2 config for Oracle Cloud — scraper only
// The web frontend runs on Vercel, NOT here
module.exports = {
  apps: [
    {
      name: 'sfc-scraper',
      script: 'node_modules/.bin/tsx',
      args: 'scraper/cron.ts',
      cwd: '/home/ubuntu/sfc-leadengine',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '700M',  // Restart before OOM kill on 1GB server
      node_args: '--max-old-space-size=512',  // Cap Node.js heap at 512MB
      env: {
        NODE_ENV: 'production',
        // Playwright memory optimizations
        PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '0',
        // Slow down scraper cycles to reduce peak memory
        SCRAPER_DELAY_MIN: '3000',
        SCRAPER_DELAY_MAX: '7000',
        SCRAPER_BATCH_SIZE: '50',
      },
      error_file: '/home/ubuntu/sfc-leadengine/logs/scraper-error.log',
      out_file: '/home/ubuntu/sfc-leadengine/logs/scraper-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      restart_delay: 10000,
      max_restarts: 999,
      min_uptime: '30s',
    },
  ],
};
