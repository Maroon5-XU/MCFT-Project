import { execFileSync } from 'node:child_process';

/** Rebuilds the throwaway database with migrations, synthetic seed and demo accounts. */
export default function globalSetup(): void {
  execFileSync('pnpm', ['--filter', '@mcft/api', 'db:reset'], {
    stdio: 'inherit',
    env: { ...process.env, LOCAL_DB_NAME: 'mcft_e2e' },
  });
}
