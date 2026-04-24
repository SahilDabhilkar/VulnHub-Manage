module.exports = {
  apps: [
    {
      name: 'vulnhub-api',
      script: './server/index.js',
      cwd: './server',
      instances: 'max', // Utilize all CPU cores (Enterprise clustering)
      exec_mode: 'cluster',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'development'
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 4000
      },
      log_date_format: 'YYYY-MM-DD HH:mm Z',
      error_file: '../logs/api-error.log',
      out_file: '../logs/api-out.log',
      merge_logs: true,
      time: true
    }
  ]
};
