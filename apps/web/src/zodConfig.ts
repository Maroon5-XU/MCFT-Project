import { z } from 'zod';

// Zod compiles fast object parsers with `new Function` when eval is allowed. The production
// Content-Security-Policy (vercel.json) forbids eval, and Zod's probe for it is reported as a
// CSP violation even though Zod then falls back. Opting out up front keeps the console clean.
// Imported first in main.tsx so it runs before any schema in @mcft/shared is created.
z.config({ jitless: true });
