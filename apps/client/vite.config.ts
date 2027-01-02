import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const apiTarget = process.env.VITE_API_TARGET || 'http://localhost:3001';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/socket.io': {
        target: apiTarget,
        ws: true,
        changeOrigin: true,
      },
      '/health': {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    // Rapier WASM is lazily loaded only during active races (never blocks initial boot)
    chunkSizeWarningLimit: 2400,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('@dimforge/rapier3d') || id.includes('@react-three/rapier')) {
            return 'vendor-rapier';
          }
          if (id.includes('postprocessing') || id.includes('@react-three/postprocessing')) {
            return 'vendor-postprocessing';
          }
          if (id.includes('@react-three/drei') || id.includes('@react-three/fiber')) {
            return 'vendor-r3f';
          }
          if (id.includes('/three/') || id.includes('\\three\\')) {
            return 'vendor-three';
          }
          if (id.includes('socket.io') || id.includes('engine.io')) {
            return 'vendor-socketio';
          }
          return 'vendor-core';
        },
      },
    },
  },
});
