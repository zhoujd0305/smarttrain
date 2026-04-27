module.exports = {
  apps: [
    {
      name: 'smarttrain-backend',
      script: './dist/app.js',

      // 集群模式配置
      // 注意：instances 和 PM2_INSTANCES 环境变量需要保持一致
      // 开发环境使用2个实例，生产环境使用所有CPU核心
      instances: 2,
      exec_mode: 'cluster',  // 集群模式

      // 内存管理
      max_memory_restart: '1G',  // 内存超过1G自动重启

      // 日志配置
      log_file: './logs/combined.log',
      out_file: './logs/out.log',
      error_file: './logs/error.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,  // 合并所有worker的日志

      // 进程管理
      min_uptime: '10s',  // 最小运行时间，避免频繁重启
      max_restarts: 10,   // 最大重启次数
      restart_delay: 4000, // 重启延迟

      // 环境变量
      env: {
        NODE_ENV: 'development',
        PM2_INSTANCES: '2'  // 开发环境使用2个实例，与 instances 保持一致
      },
      env_production: {
        NODE_ENV: 'production',
        PM2_INSTANCES: '16'  // 生产环境使用16个实例（与CPU核心数一致）
      },
      
      // 监控配置
      monitoring: true,
      
      // 自动重启配置
      autorestart: true,
      
      // 优雅关闭
      kill_timeout: 5000,
      listen_timeout: 10000,
      
      // 健康检查
      health_check_grace_period: 30000,
      
      // 进程名显示实例ID
      instance_var: 'INSTANCE_ID',
      
      // 不显示进程ID在名称中（更整洁）
      pmx: false,
      
      // 错误处理
      // 当进程崩溃时的处理
      // PM2会自动重启，这里可以添加额外的错误处理逻辑
    }
  ],
  
  // 部署配置（可选）
  deploy: {
    production: {
      user: 'deploy',
      host: ['your-server.com'],
      ref: 'origin/main',
      repo: 'git@github.com:your-repo/smarttrain.git',
      path: '/var/www/smarttrain',
      'post-deploy': 'cd backend && npm install && npm run build && pm2 reload ecosystem.config.js --env production'
    }
  }
};
