# Local setup (migrations, seed, safe email)

## Prerequisites

- Postgres 16+ listening on localhost
- Node 22+ (repo engines may warn on older versions)
- Copy `.env.example` → `.env.local` and fill required values

## 1. Create an empty database and apply migrations

```bash
createdb salonflow   # or any empty DB name you put in DATABASE_URL
npm run db:migrate
```

`db:migrate` loads `DATABASE_URL` from `.env.local`, applies every
`db/migrations/public/*.sql` file in lexical order, and records each file in
`schema_migrations`. Re-runs skip already-applied files. CI / production
automation calls `node scripts/migrate.mjs` with `DATABASE_URL` in the
environment (no `.env.local`).

### Existing / production databases (hand-applied schema)

`001_init.sql` uses bare `CREATE TABLE` (no `IF NOT EXISTS`). If the database
already has tables but **no** `schema_migrations` rows, plain `db:migrate` will
fail on `001`. In that case, once:

```bash
npm run db:migrate:mark-applied
```

This records every current `*.sql` file as applied **without** re-running SQL.
Afterwards `npm run db:migrate` only applies newer files. `022_baseline_missing_schema.sql`
is idempotent (`IF NOT EXISTS`) for catch-up on drifted columns/tables.

Prove against a schema-only copy of the local DB:

```bash
npm run db:migrate:test-baseline
```

To prove a clean empty environment:

```bash
dropdb --if-exists salonflow_migrate_proof
createdb salonflow_migrate_proof
DATABASE_URL=postgresql://$USER@localhost:5432/salonflow_migrate_proof npm run db:migrate
npm test
npm run build
```

Then start the app against that DB (or your normal `salonflow` DB) with
`npm run dev`.

## 2. Seed disposable accounts

Seed refuses to run unless `DATABASE_URL` points at **localhost** / `127.0.0.1`.

```bash
# SEED_* values live in .env.local (see .env.example). They are never printed.
npm run seed
```

Creates:

- one published disposable tenant (`SEED_TENANT_SLUG`) with services, staff,
  working hours, and bookings in several statuses
- an owner login (`SEED_OWNER_EMAIL` / `SEED_OWNER_PASSWORD`)
- a staff portal login (`SEED_STAFF_EMAIL` / `SEED_STAFF_PASSWORD`)
- a super-admin tenant (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`)

Point `DEV_TENANT_SLUG` at `SEED_TENANT_SLUG` for apex `localhost` booking smoke.
In development, `{slug}.localhost:3000` also resolves that tenant via Host.

## 3. Safe email / WhatsApp in development

`EMAIL_MODE=log` (default when `NODE_ENV` is not `production`) writes outbound
email and WhatsApp bodies as HTML files under `tmp/outbox/` instead of calling
Resend or Twilio.

Set `EMAIL_MODE=send` only when you intentionally want live providers (requires
`RESEND_API_KEY` / Twilio vars).

## 4. Production migrations (GitHub Actions)

On every push to `main` (and via **Actions → Migrate → Run workflow**),
`.github/workflows/migrate.yml` runs `node scripts/migrate.mjs` against the
repo secret `DATABASE_URL`.

1. GitHub → repo → **Settings → Secrets and variables → Actions**
2. Add secret `DATABASE_URL`
3. Prefer a **Session / direct** Postgres URL (port `5432`) for this secret —
   Transaction pooler (`6543`) is fine for the Vercel app, but DDL is more
   reliable on a session connection.
4. Do **not** automate `db:migrate:mark-applied` — that is a one-time human
   baseline for hand-bootstrapped databases.

## 5. Playwright end-to-end tests

Requires a migrated local DB, `.env.local` with `SEED_*` credentials, and
`EMAIL_MODE=log` (default outside production). Tests re-seed via global setup,
start `next dev` on port 3000 (so `*.localhost` tenant Host resolution and
`DEV_TENANT_SLUG` work), and write confirmation/verification emails to
`tmp/outbox/`.

```bash
# first time only — installs Chromium for Playwright
npx playwright install chromium

npm run seed          # optional; global setup also seeds
npm run test:e2e      # Playwright (workers=1); starts next dev itself
```

Coverage (`tests/e2e/`):

1. Public booking → success + outbox confirmation email  
2. Double-booking → second session lands on `/book/time?conflict=1`  
3. Owner: login → add service → manual booking → cancel  
4. Staff: login → own schedule only  
5. Signup → verify via outbox link → dashboard  

Screenshot walk (desktop 1280 + mobile 375) lands in `tmp/e2e-screenshots/`.
HTML report: `tmp/playwright-report/` (`npx playwright show-report tmp/playwright-report`).

Point `DEV_TENANT_SLUG` at `SEED_TENANT_SLUG` (or let the Playwright config
override it) so apex `localhost` and `{slug}.localhost` resolve the seeded
tenant.

## 6. Run the app

```bash
npm run dev
```

Open `http://localhost:3000` (marketing) or `http://{SEED_TENANT_SLUG}.localhost:3000`
(tenant site + `/book`).

## 6. Playwright end-to-end suite

```bash
npx playwright install chromium   # once
npm run test:e2e
```

What it does:

- Creates / migrates / seeds a dedicated local DB `salonflow_e2e` (never your
  day-to-day DB, never production). `SEED_TENANT_SLUG` must not be `lona`.
- Starts `next dev` on `127.0.0.1:3000` with `EMAIL_MODE=log` and
  `DATABASE_URL` pointed at `salonflow_e2e`.
- Runs every spec in `tests/e2e/` on **desktop (1280px)** and **mobile
  (375px / iPhone)** against `http://{SEED_TENANT_SLUG}.localhost:3000` and
  `http://127.0.0.1:3000` only.
- Reads confirmation / verification / reminder mail from `tmp/outbox/`.

Requirements:

- Postgres on localhost (same as §1)
- Filled `SEED_*` credentials in `.env.local`
- Chromium via Playwright
- Reminder coverage calls `scripts/e2e-run-reminders.ts` (same 24h window as
  the Inngest job). You do **not** need the Inngest dev server for
  `npm run test:e2e`; start `npx inngest-cli@latest dev` only if you want to
  exercise the real `/api/inngest` webhook locally.

Safety: the suite refuses non-localhost DB URLs and refuses `SEED_TENANT_SLUG=lona`.
