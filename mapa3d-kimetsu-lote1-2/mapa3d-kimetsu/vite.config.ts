import { defineConfig } from 'vite';

// Os JSONs ficam em public/maps/ e são servidos iguais em dev e build.
export default defineConfig({
  base: '/',
  server: { port: 5173 },
  build: { outDir: 'dist', sourcemap: false, chunkSizeWarningLimit: 1200 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
