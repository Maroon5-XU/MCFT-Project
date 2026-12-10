import { z } from 'zod';

/** VITE_ variables are public and compiled into the bundle. Only publishable values belong here. */
const envSchema = z.object({
  VITE_SUPABASE_URL: z.url(),
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

export type WebEnv = z.infer<typeof envSchema>;

export function readEnv(source: Record<string, unknown> = import.meta.env): WebEnv {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Web app configuration is incomplete:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
