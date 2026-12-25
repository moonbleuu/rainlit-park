import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 5174, strictPort: true },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) { if (id.includes('/node_modules/three/')) return 'three'; },
      },
    },
  },
});
