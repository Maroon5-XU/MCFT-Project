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
legacy/           Original static dashboard mockup, kept for reference until fully ported
```

## Getting started

Prerequisites: Node 22 or newer and pnpm 10 (`corepack enable` installs the pinned version).

```bash
pnpm install
cp .env.example .env     # local settings; never commit .env
pnpm dev                 # web on http://localhost:5173, API on http://localhost:4000
```

The web dev server proxies `/api` to the API, so the browser only talks to one origin.

## Scripts

Run from the repository root:

| Command          | What it does                                   |
| ---------------- | ---------------------------------------------- |
| `pnpm dev`       | Start the web app and API with live reload     |
| `pnpm check`     | Type-check, lint, format check and all tests   |
| `pnpm typecheck` | TypeScript in every package                    |
| `pnpm lint`      | ESLint, including accessibility and hook rules |
| `pnpm format`    | Format everything with Prettier                |
| `pnpm test`      | Unit and API tests in every package            |
| `pnpm build`     | Production builds of the web app and API       |

CI runs the same steps on every pull request.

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

- Codes and statuses: `MALFORMED_REQUEST` 400, `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT` 409, `PAYLOAD_TOO_LARGE` 413, `VALIDATION_FAILED` 422, `RATE_LIMITED` 429, `INTERNAL_ERROR` 500. They are defined once in `packages/shared/src/errors.ts`.
- Every response carries an `X-Request-Id` header that matches the `request_id` in error bodies and the server log.

## Data and secrets

- Never commit `.env` files, keys or real employee data. `.gitignore` blocks `.env*` and spreadsheet files.
- The `Active-Employees-2026.xlsx` roster also contains payroll and bank sheets. Only its `ACTIVE EMPLOYEES` sheet may be imported, through the import script, straight into the database.
- Demo and test data are synthetic.

## Delivery phases

1. Foundation: monorepo, CI, app shell, API skeleton _(this phase)_
2. Data and access: database schema, Supabase Auth, roles, reference data
3. Records and monitoring: employee profiles, HR entry, evidence uploads, certification monitoring, live dashboard
4. Verification: employee submissions, review queue, versioning, audit log
5. Search and reporting: qualified-employee finder, skills matrix, training compliance, deploy
