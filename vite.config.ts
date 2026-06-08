import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    
    // 根据环境选择API目标地址
    const isProduction = mode === 'production';
    const apiTarget = isProduction 
      ? 'https://learning.newbund31.com'  // 生产环境使用域名
      : 'https://localhost:8921';          // 开发环境使用本地地址
    
    return {
      server: {
        port: 8920,
        host: '0.0.0.0',
        https: mode === 'development' ? {
          key: fs.readFileSync(path.resolve(__dirname, './backend/certs/newbund31.com.key')),
          cert: fs.readFileSync(path.resolve(__dirname, './backend/certs/newbund31.com.pem')),
        } : undefined,
        historyApiFallback: true,
        hmr: {
          host: 'learning.newbund31.com',
          port: 8920,
          protocol: 'wss',
        },
        proxy: mode === 'development' ? {
          '/api': {
            target: 'https://localhost:8921',
            changeOrigin: true,
            secure: false, // Allow self-signed certificates
          },
          // Proxy uploads requests to backend for static file access
          '/uploads': {
            target: 'https://localhost:8921',
            changeOrigin: true,
            secure: false, // Allow self-signed certificates
          },
          // Proxy socket.io requests to backend for real-time communication
          '/socket.io': {
            target: 'https://localhost:8921',
            changeOrigin: true,
            secure: false,
            ws: true,
          },
        } : undefined,
      },
      plugins: [react()],
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.ALIYUN_API_KEY': JSON.stringify(env.ALIYUN_API_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});