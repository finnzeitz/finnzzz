import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relative Pfade -> später leicht als App (Capacitor/Cordova) verpackbar
  server: { host: true, port: 5173 },
  build: { target: 'es2020', chunkSizeWarningLimit: 800 },
});
