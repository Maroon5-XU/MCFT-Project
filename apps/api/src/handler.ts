import { bootstrap } from './bootstrap';

// Every Vercel deployment, preview included, is a production build. NODE_ENV is defaulted here
// and not in the project's environment variables: set there, it also reaches `pnpm install`,
// which then skips the devDependencies the build needs.
process.env.NODE_ENV ??= 'production';

/**
 * Vercel Function entry (see /api/index.js and vercel.json). The app, its database pool and its
 * cached signing keys are created once per function instance and reused across requests; an
 * Express app is itself a (req, res) handler, so it is the default export.
 */
const { app } = bootstrap();

export default app;
