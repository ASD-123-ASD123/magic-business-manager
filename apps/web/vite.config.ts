import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // نفس الأصل (same-origin) للواجهة والـ API ⇒ كوكي التجديد SameSite=Strict يعمل
    proxy: { '/api': { target: process.env.API_URL ?? 'http://localhost:3000', changeOrigin: false } },
  },
  build: { sourcemap: false, chunkSizeWarningLimit: 1500 },
  test: { environment: 'jsdom', globals: false },
});
