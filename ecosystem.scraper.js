// PM2 config for Oracle Cloud — scraper only
// VM: VM.Standard3.Flex | 16GB RAM | Mumbai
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
      max_memory_restart: '12G',       // 16GB VM — restart only if truly leaking
      node_args: '--max-old-space-size=8192',  // 8GB Node heap
      env: {
        NODE_ENV: 'production',
        PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '0',
        // Faster cycles — 16GB handles it
        SCRAPER_DELAY_MIN: '1000',
        SCRAPER_DELAY_MAX: '3000',
        SCRAPER_BATCH_SIZE: '200',
      },
      error_file: '/home/ubuntu/sfc-leadengine/logs/scraper-error.log',
      out_file: '/home/ubuntu/sfc-leadengine/logs/scraper-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      restart_delay: 5000,
      max_restarts: 999,
      min_uptime: '30s',
    },
  ],
};
