const path = require('path');

module.exports = {
  apps: [
    {
      name: 'smarttrain-backend',
      script: 'src/app.ts',
      interpreter: 'node',
      interpreter_args: `-r ${path.join(__dirname, 'node_modules/ts-node/register')}`,
      
      // 使用fork模式（更稳定，兼容ES模块）
      // 如需集群模式，建议先修复TypeScript编译错误后使用编译后的dist/app.js
      instances: 1,
      exec_mode: 'fork',
      
      // 内存管理
      max_memory_restart: '2G',
      
      // 日志配置
      log_file: './logs/combined.log',
      out_file: './logs/out.log',
      error_file: './logs/error.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      
      // 进程管理
      min_uptime: '10s',
      max_restarts: 10,
      restart_delay: 4000,
      
      // 环境变量
      env: {
        NODE_ENV: 'development',
        PM2_INSTANCES: '1',
        TS_NODE_TRANSPILE_ONLY: 'true'
      },
      env_production: {
        NODE_ENV: 'production',
        PM2_INSTANCES: '1',
        TS_NODE_TRANSPILE_ONLY: 'true'
      },
      
      // 监控配置
      monitoring: true,
      autorestart: true,
      
      // 优雅关闭
      kill_timeout: 5000,
      listen_timeout: 10000,
    }
  ]
};
