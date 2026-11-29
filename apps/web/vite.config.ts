import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const webRoot = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  root: webRoot,
  plugins: [react()],
  base: './',
  build: {
    outDir: fileURLToPath(new URL('../../dist', import.meta.url)),
    emptyOutDir: true,
  },
  server: {
    fs: {
      allow: [
        repoRoot,
        realpathSync(fileURLToPath(new URL('../../node_modules', import.meta.url))),
      ],
    },
    proxy: {
      '/api': {
        target: process.env.AGAP_API_TARGET ?? 'http://127.0.0.1:4100',
        changeOrigin: false,
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: [fileURLToPath(new URL('./src/test/setup.ts', import.meta.url))],
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['node_modules', '.worktrees'],
  },
});
