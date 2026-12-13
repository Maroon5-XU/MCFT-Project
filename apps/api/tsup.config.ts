import { defineConfig } from 'tsup';

export default defineConfig({
  // server: long-running Node process. handler: the Vercel Function's entry (no listen()).
  entry: ['src/server.ts', 'src/handler.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  sourcemap: true,
  clean: true,
  // The shared package ships TypeScript source, so it is bundled into the API build.
  noExternal: ['@mcft/shared'],
});
