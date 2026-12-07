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

`db:migrate` applies every `db/migrations/public/*.sql` file in lexical order and
records each file in `schema_migrations`. Re-runs skip already-applied files.

To prove a clean environment:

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

## 4. Run the app

```bash
npm run dev
```

Open `http://localhost:3000` (marketing) or `http://{SEED_TENANT_SLUG}.localhost:3000`
(tenant site + `/book`).
