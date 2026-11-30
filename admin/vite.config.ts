import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },
    server: {
      port: 5173,
      // In dev, /api is proxied to the local API so the browser never needs CORS.
      proxy: {
        '/api': {
          target: env.API_PROXY_TARGET ?? 'http://localhost:5080',
          changeOrigin: true,
        },
      },
    },
  };
});
