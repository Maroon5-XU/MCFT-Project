// Vercel Function: the whole REST API under /api/*. vercel.json rewrites every /api/ request
// here; Express sees the original path. The handler is built by `pnpm --filter @mcft/api build`
// (part of the Vercel build command) and bundles @mcft/shared.
export { default } from '../apps/api/dist/handler.js';
