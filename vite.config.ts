import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 8920,
        host: '0.0.0.0',
        https: {
          key: fs.readFileSync(path.resolve(__dirname, './backend/certs/newbund31.com.key')),
          cert: fs.readFileSync(path.resolve(__dirname, './backend/certs/newbund31.com.pem')),
        },
        historyApiFallback: true,
        proxy: {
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
        },
      },
      plugins: [react()],
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});