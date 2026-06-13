import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// Dev server runs on port 3000 because the backend's default CORS allow-list
// is http://localhost:3000 (see backend application.yml `cors.allowed-origins`).
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 3000,
    strictPort: true,
  },
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router'],
          query: ['@tanstack/react-query', 'zustand', 'zod'],
          // three is only reachable through the dynamic import in Turbine3D,
          // so this chunk stays lazy — never part of the initial load.
          three: ['three'],
        },
      },
    },
  },
});
