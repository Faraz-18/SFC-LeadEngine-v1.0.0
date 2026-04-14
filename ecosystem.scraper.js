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
      max_memory_restart: '800M',
      env: {
        NODE_ENV: 'production',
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
