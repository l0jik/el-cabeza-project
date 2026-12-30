import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  server: { hmr: process.env['NO_HMR'] ? false : undefined },
  worker: { format: 'es' },
  test: { testTimeout: 180_000 },
} as Parameters<typeof defineConfig>[0]);
