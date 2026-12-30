import { defineConfig } from 'vite';
/** Built with `npx vite build -c openings/vite.config.ts`. */
export default defineConfig({ root: import.meta.dirname, base: './', publicDir: false, build: { target: 'es2022', outDir: '../dist-openings', emptyOutDir: true, modulePreload: false, chunkSizeWarningLimit: 900, assetsInlineLimit: 0, rollupOptions: { output: { entryFileNames: 'a/[name].js', assetFileNames: 'a/[name][extname]' } } }, worker: { format: 'es', rollupOptions: { output: { entryFileNames: 'a/worker.js' } } } });
