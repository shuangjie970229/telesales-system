module.exports = {
  apps: [{
    name: 'telesales-server',
    script: './dist/index.js',
    cwd: '/opt/telesales/server',
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '500M',
    env: {
      NODE_ENV: 'production',
      PORT: 3001,
    },
    error_file: '/opt/telesales/logs/error.log',
    out_file: '/opt/telesales/logs/out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss',
  }]
};
