# MCFT Employee Skills & Competency Management System

A web app that gives MCFT Philippines one place to record, verify and search employee skills, certifications and training. Employees submit their own records, managers and HR verify them, and management can find qualified people by skill, certification, training, department or position.

It does not handle payroll, attendance, leave, recruitment, accounting or automatic job assignment.

## Stack

| Layer   | Choice                                                                    |
| ------- | ------------------------------------------------------------------------- |
| Web app | React 19, TypeScript, Vite, React Router, TanStack Query, CSS Modules     |
| API     | Node 22, Express 5, TypeScript, Zod validation                            |
| Shared  | `@mcft/shared`: Zod schemas and types used by both the web app and API    |
| Data    | Supabase (Postgres, Auth, Storage), added in phase 2                      |
| Quality | Vitest, Testing Library, Supertest, ESLint, Prettier, GitHub Actions (CI) |

## Repository layout

```
apps/web          React app (dashboard, employees, verifications, ...)
apps/api          Express REST API under /api/v1
packages/shared   Zod schemas, enums and API types shared by web and API
e2e/              Playwright end-to-end tests of the main flows
legacy/           Original static dashboard mockup, kept for reference until fully ported
```

## Getting started

Prerequisites: Node 22 or newer, pnpm 10 (`corepack enable` installs the pinned version) and
PostgreSQL 15 or newer listening on port 54322. `supabase start` provides one; so does any local
Postgres with `-p 54322`.

```bash
pnpm install
cp .env.example .env     # local settings; never commit .env
pnpm db:reset            # builds the mcft_dev database: migrations, synthetic seed, demo accounts
pnpm dev:auth            # terminal 1: local stand-in for Supabase Auth on :54321
pnpm dev                 # terminal 2: web on http://localhost:5173, API on http://localhost:4000
```

The web dev server proxies `/api` to the API, so the browser only talks to one origin.

### Demo accounts

All use the `DEMO_USER_PASSWORD` from `.env`. They are linked to invented employees in
`supabase/seed.sql`.

| Role     | Email                          | Sees                              |
| -------- | ------------------------------ | --------------------------------- |
| Admin    | admin@example.com              | Everything, including settings    |
| HR       | maricel.gatchalian@example.com | All departments; manages training |
| Manager  | paolo.dimaculangan@example.com | Technical department only         |
| Manager  | liza.fernandez@example.com     | Operations department only        |
| Employee | emmanuel.tolentino@example.com | Their own profile and submissions |

### Hosted Supabase

1. Apply `supabase/migrations` and `supabase/seed.sql` to the project (`supabase db push`, or the
   SQL editor in order). Never run `supabase/tests/local-bootstrap.sql` there.
2. In the SQL editor: `alter role mcft_api with login password '<generated secret>';` and use that
   password in the API's `DATABASE_URL`.
3. Set `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `DEMO_USER_PASSWORD` and `DATABASE_URL` in `.env`,
   then run `pnpm demo-users` to create the demo accounts. Use a private password here: the
   hosted app is on the internet, and the script refuses the local default.

## Scripts

Run from the repository root:

| Command          | What it does                                   |
| ---------------- | ---------------------------------------------- |
| `pnpm dev`       | Start the web app and API with live reload     |
| `pnpm dev:auth`  | Local stand-in for Supabase Auth (dev only)    |
| `pnpm db:reset`  | Rebuild the local database with seed data      |
| `pnpm check`     | Type-check, lint, format check and all tests   |
| `pnpm typecheck` | TypeScript in every package                    |
| `pnpm lint`      | ESLint, including accessibility and hook rules |
| `pnpm format`    | Format everything with Prettier                |
| `pnpm test`      | Unit and API tests in every package            |
| `pnpm test:e2e`  | Browser tests of the main flows (see below)    |
| `pnpm build`     | Production builds of the web app and API       |

CI runs the same steps on every pull request.

`pnpm test:e2e` starts its own web app, API and auth stand-in on ports 5180, 4180 and 54380
against a throwaway `mcft_e2e` database, so it never touches development data. It needs the
local Postgres on 54322 and a Chromium for Playwright: run
`pnpm --filter @mcft/e2e exec playwright install chromium` once, or point `PW_CHROMIUM_PATH` at
an existing Chromium binary.

## API conventions

- Every route is under `/api/v1` and returns JSON.
- Every error, whatever the status, has the same shape. Branch on `code`, never on `message`:

  ```json
  {
    "error": {
      "code": "VALIDATION_FAILED",
      "message": "Required fields are missing or invalid.",
      "details": [{ "field": "expires_on", "issue": "expires_on must be after issued_on." }],
      "request_id": "req_6c83efc9-5fc3-48cc-a0ca-9fc80b836f75"
    }
  }
  ```

- Codes and statuses: `MALFORMED_REQUEST` 400, `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT` 409, `PAYLOAD_TOO_LARGE` 413, `VALIDATION_FAILED` 422, `PRECONDITION_REQUIRED` 428, `RATE_LIMITED` 429, `INTERNAL_ERROR` 500. They are defined once in `packages/shared/src/errors.ts`.
- Every response carries an `X-Request-Id` header that matches the `request_id` in error bodies and the server log.
- Every route except `/health` needs `Authorization: Bearer <Supabase access token>`. Tokens are
  verified against the project's published signing keys, and the user must have an active
  `app_users` row. Tokens never travel in cookies, so cross-site request forgery does not apply.
- Editable records carry a `version`. `GET` returns it as an `ETag`; `PATCH` must send it back in
  `If-Match`. A missing header gets 428, an outdated one gets 409, so two people editing the same
  record never silently overwrite each other.

## Data and secrets

- Never commit `.env` files, keys or real employee data. `.gitignore` blocks `.env*` and spreadsheet files.
- The `Active-Employees-2026.xlsx` roster also contains payroll and bank sheets. Only its `ACTIVE EMPLOYEES` sheet may be imported, through the import script, straight into the database.
- Demo and test data are synthetic.

## Delivery phases

1. Foundation: monorepo, CI, app shell, API skeleton
2. Data and access: database schema, Supabase Auth, roles, reference data
3. Records and monitoring: employee profiles, HR entry, evidence uploads, certification monitoring, live dashboard
4. Verification: employee submissions, review queue, versioning, audit log
5. Search and reporting: qualified-employee finder, skills matrix, training compliance, profile completeness, deploy _(this phase)_
