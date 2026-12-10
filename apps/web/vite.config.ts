import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // One .env at the repository root serves the API and the web app; only VITE_ values reach the bundle.
  envDir: '../..',
  server: {
    port: 5173,
    strictPort: true,
    // In development the API runs separately; proxying keeps the browser on one origin.
    proxy: { '/api': 'http://localhost:4000' },
  },
  build: {
    sourcemap: true,
  },
});
