module.exports = {
  apps: [{
    name: 'telesales-server',
    script: './dist/index.js',
    cwd: '/workspace/telesales-system/server',
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '500M',
    env: {
      NODE_ENV: 'production',
      PORT: 3001,
    },
    error_file: '/workspace/telesales-system/logs/error.log',
    out_file: '/workspace/telesales-system/logs/out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss',
  }]
};
