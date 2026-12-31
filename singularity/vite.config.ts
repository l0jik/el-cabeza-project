import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  server: { hmr: process.env['NO_HMR'] ? false : undefined },
  // Every package by name, and none looked for: found one by one while a page is open, each made it start again, which the
  // browser tests met on a machine that had never served it.
  optimizeDeps: {
    noDiscovery: true,
    include: [
      '@preact/signals', 'preact', 'preact/hooks', 'preact/jsx-runtime', 'preact/jsx-dev-runtime', 'three',
      'three/addons/environments/RoomEnvironment.js', 'three/addons/objects/Reflector.js',
      'three/examples/jsm/lines/LineMaterial.js', 'three/examples/jsm/lines/LineSegments2.js', 'three/examples/jsm/lines/LineSegmentsGeometry.js', 'three/examples/jsm/utils/BufferGeometryUtils.js',
    ],
  },
  worker: { format: 'es' },
  test: { testTimeout: 180_000 },
} as Parameters<typeof defineConfig>[0]);
