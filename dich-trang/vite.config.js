import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  server: { port: 5173 },
  preview: { port: 4173 },
  build: { outDir: 'dist', chunkSizeWarningLimit: 4000, target: 'es2022' },
});
