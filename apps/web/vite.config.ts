import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * Vite applies NODE_ENV=development from .env files even to `vite build`, which ships React's
 * development build (twice the size, much slower). Stop the build with the fix instead.
 */
function requireProductionBuild(): Plugin {
  return {
    name: 'mcft:require-production-build',
    apply: 'build',
    configResolved(config) {
      if (!config.isProduction) {
        throw new Error(
          'This build would use React development builds because NODE_ENV=development is set ' +
            '(usually in the repository .env). Remove NODE_ENV from .env and build again.',
        );
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), requireProductionBuild()],
  // One .env at the repository root serves the API and the web app; only VITE_ values reach the bundle.
  envDir: '../..',
  server: {
    port: 5173,
    strictPort: true,
    // In development the API runs separately; proxying keeps the browser on one origin.
    // The end-to-end suite points it at its own API instance.
    proxy: { '/api': process.env.MCFT_API_PROXY_TARGET ?? 'http://localhost:4000' },
  },
  build: {
    sourcemap: true,
    rolldownOptions: {
      output: {
        // Libraries change far less often than app code: separate chunks stay cached across
        // releases, and no single file is large.
        codeSplitting: {
          groups: [
            { name: 'react', test: /[\\/]node_modules[\\/](?:react|react-dom|scheduler)[\\/]/ },
            { name: 'router', test: /[\\/]node_modules[\\/]react-router[\\/]/ },
            { name: 'auth', test: /[\\/]node_modules[\\/]@supabase[\\/]/ },
            // src/zodConfig.ts rides in the zod chunk so it runs before any chunk creates a schema.
            { name: 'zod', test: /[\\/]node_modules[\\/]zod[\\/]|[\\/]src[\\/]zodConfig\.ts$/ },
            { name: 'vendor', test: /[\\/]node_modules[\\/]/ },
          ],
        },
      },
    },
  },
});
