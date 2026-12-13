# Deploying to Supabase and Vercel

One Vercel project serves everything from one origin:

- the web app (static files from `apps/web/dist`, cached by Vercel's CDN), and
- the REST API, as one Vercel Function at `api/index.js` that runs the Express app for every
  `/api/*` request.

Supabase provides Postgres, Auth (sign-in) and Storage (evidence files). The browser talks to
Supabase only to sign in; all data goes through the API.

Allow about an hour the first time. You need owner access to the GitHub repository, a Supabase
account and a Vercel account.

## 1. Create the Supabase project

1. Create a new project. Pick the **Southeast Asia (Singapore)** region: the API runs in
   Vercel's Singapore region (`sin1`, set in `vercel.json`), and every request makes several
   database round trips, so the two must be close.
2. Save the database password it generates in a password manager. It belongs to the `postgres`
   role and is only for running migrations; the app never uses it.
3. **Project Settings → JWT Keys**: the API verifies sign-in tokens against the project's
   published signing keys. If the project still uses the legacy HS256 shared secret, rotate to
   the asymmetric (ECC) signing key, or set `SUPABASE_JWT_SECRET` on the API (step 4).
4. **Authentication → Sign In / Providers**: turn off **Allow new users to sign up**. Accounts
   are created by HR and the admin, never by visitors. (A self-registered account would get
   `403` from the API anyway, because it has no `app_users` row.)
5. **Database → Settings → SSL Configuration**: turn on **Enforce SSL on incoming connections**
   and download the CA certificate. Its contents become `DATABASE_SSL_CA`.

## 2. Create the schema and seed data

From a checkout of the repository, with the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started):

```bash
supabase login
supabase link --project-ref <project-ref>      # asks for the postgres password from step 1.2
supabase db push --include-seed                # migrations, then supabase/seed.sql
```

Without the CLI, run each file in `supabase/migrations` in name order in the SQL editor, then
`supabase/seed.sql`. Never run `supabase/tests/local-bootstrap.sql` on a hosted project: it is a
stand-in for Supabase's own schemas and only exists for local databases.

The migrations create the private `evidence` storage bucket, the `mcft_api` role the API signs
in as, and that role's limits (10 s per statement, 30 s idle in a transaction). Row Level
Security denies everything to `anon` and `authenticated`, so the publishable key in the browser
cannot read any table directly.

`supabase/seed.sql` holds only invented employees, departments and records. Never load the real
roster workbook here: it also contains payroll and bank sheets.

## 3. Give the API its database login

Generate a long random password (`openssl rand -base64 32`) and run this in the SQL editor:

```sql
alter role mcft_api with login password '<generated password>';
```

The API connects through Supabase's **transaction pooler**, which suits serverless functions
that start and stop often. In **Connect → Transaction pooler**, copy the connection string and
change its user and password to the API role. It looks like this:

```
postgres://mcft_api.<project-ref>:<generated password>@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres
```

- Keep the host and port (`6543`) exactly as Supabase shows them.
- The user is `mcft_api.<project-ref>`, not `postgres`.
- Do not add `sslmode` to the URL. TLS comes from `DATABASE_SSL_CA`, which verifies the server
  certificate; an `sslmode` in the URL would override that setting.
- If the password contains `@`, `:` or `/`, URL-encode it.

## 4. Create the Vercel project

1. **Add New → Project**, import the GitHub repository.
2. Leave **Root Directory** as the repository root and **Framework Preset** as **Other**.
   `vercel.json` already sets the install, build and output settings, the function region, the
   rewrites and the security headers. Node.js 22 comes from `engines` in `package.json`.
3. Add these environment variables (Production, and Preview if you use preview deployments):

| Variable                        | Value                                                                  | Sensitive |
| ------------------------------- | ---------------------------------------------------------------------- | --------- |
| `DATABASE_URL`                  | the pooler URL from step 3                                             | yes       |
| `DATABASE_SSL_CA`               | contents of the CA certificate from step 1.5 (whole PEM)               | no        |
| `DATABASE_POOL_MAX`             | `5`                                                                    | no        |
| `SUPABASE_URL`                  | `https://<project-ref>.supabase.co`                                    | no        |
| `SUPABASE_SECRET_KEY`           | **Project Settings → API Keys → Secret key** (`sb_secret_…`)           | yes       |
| `CORS_ORIGINS`                  | the production URL, e.g. `https://mcft-skills.vercel.app`              | no        |
| `VITE_SUPABASE_URL`             | same as `SUPABASE_URL`                                                 | no        |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | **Project Settings → API Keys → Publishable key** (`sb_publishable_…`) | no        |
| `SUPABASE_JWT_SECRET`           | only if you kept the legacy shared secret in step 1.3                  | yes       |

- **Do not set `NODE_ENV`.** Vercel would also apply it to `pnpm install`, which then skips the
  build tools. The API function runs in production mode on its own (`apps/api/src/handler.ts`).
- `VITE_` variables are compiled into the public JavaScript. Only the URL and the publishable
  key go there, never the secret key or the database URL.
- Optional: `LOG_LEVEL` (default `info`), `EVIDENCE_BUCKET` (default `evidence`),
  `RATE_LIMIT_PER_IP` (default 1200 a minute) and `RATE_LIMIT_PER_USER` (default 300 a minute).

4. Deploy. The build runs `pnpm --filter @mcft/api build && pnpm --filter @mcft/web build`.
   Every variable is validated when the API starts, so a missing or malformed one shows up as a
   clear error in **Logs** on the first request, not as odd behaviour later.
5. If the production URL differs from what you put in `CORS_ORIGINS`, update it and redeploy.

## 5. Create the demo accounts

The demo accounts (`admin@example.com` and the four `@example.com` people in the README) are
created in Supabase Auth and linked to their invented employees by a script you run once from
your own machine. Put the values in a file the repository ignores, so they never reach shell
history or Git:

```bash
cat > .env.hosted <<'ENV'
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SECRET_KEY=sb_secret_...
DATABASE_URL=postgres://mcft_api.<project-ref>:<password>@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres
DATABASE_SSL_CA="-----BEGIN CERTIFICATE-----
...
-----END CERTIFICATE-----"
DEMO_USER_PASSWORD=<a private password, at least 10 characters>
ENV
set -a; . ./.env.hosted; set +a
pnpm demo-users
```

The script refuses the local default password for a hosted project. Share the demo password
only with the people presenting. Running the script again resets the passwords and is safe.

## 6. Smoke test

Run through this after every production deploy:

- [ ] `curl https://<app>/api/v1/health` returns `{"data":{"status":"ok",…}}`.
- [ ] `curl -sI https://<app>/` shows `content-security-policy`, `strict-transport-security`
      and `x-frame-options: DENY`.
- [ ] Sign in as HR (`maricel.gatchalian@example.com`): the dashboard, employees, skills
      matrix, training and reports pages load, and the browser console shows no errors.
- [ ] Sign in as a manager (`paolo.dimaculangan@example.com`): only the Technical department is
      visible.
- [ ] Sign in as the employee (`emmanuel.tolentino@example.com`): add a certification with a
      PDF as evidence. Sign in as the manager, open **Verifications**, view the evidence and
      verify it. The record shows as verified on the employee's profile.
- [ ] **Employees → Find by qualification**: Refrigerant Handling at level 3 or higher returns
      people, each with the matching level shown.
- [ ] Vercel **Logs** show no errors, and Supabase **Logs → Postgres** shows no failed logins
      for `mcft_api`.

## Operating notes

- **Logs.** The API writes one JSON line per request to Vercel's runtime logs. Every response
  carries an `X-Request-Id`, which is also in error bodies, so a user's error message can be
  matched to its log line. Tokens and cookies are redacted.
- **Rate limits** are counted in memory by each function instance, so they stop floods but are
  not an exact global count. A shared store (for example Redis) can replace the memory store if
  exact limits are needed.
- **Free-plan pausing.** Supabase pauses free projects after a week without activity. Open the
  app a day before any demo, or use a paid plan for production.
- **Rollback.** Vercel's **Instant Rollback** returns to an earlier deployment in seconds.
  Migrations only move forward, so take a backup (`supabase db dump`) before pushing new ones.
- **Custom domains.** Add the domain in Vercel, then add its URL to `CORS_ORIGINS`. If Supabase
  gets a custom domain too, add it to `connect-src` in the Content-Security-Policy in
  `vercel.json`.
- **Secrets rotation.** Rotate the secret key in Supabase (create a new one, update Vercel,
  redeploy, delete the old one) and the `mcft_api` password with `alter role` followed by a
  `DATABASE_URL` update.
