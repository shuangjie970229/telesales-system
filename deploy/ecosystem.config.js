// PM2 进程管理配置
// 使用方法：pm2 start ecosystem.config.js
module.exports = {
  apps: [{
    name: 'telesales-server',
    script: './dist/index.js',
    cwd: '/opt/telesales/server',
    instances: 1,           // SQLite 不支持多进程并发写入，必须为 1
    autorestart: true,
    max_restarts: 10,
    max_memory_restart: '500M',
    env: {
      NODE_ENV: 'production',
      PORT: 3001,
    },
    error_file: '/opt/telesales/logs/error.log',
    out_file: '/opt/telesales/logs/out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    time: true,
  }],
}
