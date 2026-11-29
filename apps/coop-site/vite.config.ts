import { defineConfig } from 'vite';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const siteRoot = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  root: siteRoot,
  base: '/',
  build: {
    outDir: resolve(siteRoot, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(siteRoot, 'index.html'),
        membership: resolve(siteRoot, 'membership/index.html'),
        privacy: resolve(siteRoot, 'privacy/index.html'),
        notFound: resolve(siteRoot, '404.html'),
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5190,
    fs: {
      allow: [
        repoRoot,
        realpathSync(fileURLToPath(new URL('../../node_modules', import.meta.url))),
      ],
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 5190,
  },
});
