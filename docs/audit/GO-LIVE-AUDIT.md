# SoloHub (SalonFlow) — Go-Live Audit

**Date:** 2026-12-01  
**Auditor:** Cursor agent (read-only; no application code changes)  
**Repo:** `/Users/shayanzarei/Desktop/salonflow`  
**Target:** first real client test account  
**Verdict: DO NOT onboard a real salon until BLOCKERs below are fixed.**

This audit followed `AGENTS.md` (timezone + overlap = law), `ROADMAP.md`, `GO_LIVE_TEST_PLAN.md`, `STRIPE_TEST_RUNBOOK.md`, and Next.js 16 docs under `node_modules/next/dist/docs/` (notably `middleware` → `proxy.ts`).

---

## How this audit was done

| Step | What ran | Result |
|------|----------|--------|
| 1. Local setup | `npm install`, `tsc --noEmit`, `npm run lint`, `npm test`, `npm run build`, inspect local Postgres + migrations vs live schema, start `npm run dev` | App builds and runs; migrations incomplete vs DB; lint fails hard |
| 2. Role flows | HTTP/HTML walk of marketing + booking pages; Live curl probes of APIs; SQL proof of exclusion constraint; **no** authenticated owner/staff/admin UI (no passwords); **no** booking submit / signup / Resend send (avoid real email); **no** Stripe Checkout (BETA_MODE blocks) | Marketing + public book UI up to confirm OK; auth/API holes confirmed live |
| 3. Code review | Static review of tenant isolation, timezone, conflict, auth, i18n, GDPR, jobs | Many BLOCKER/HIGH findings with file:line evidence |

**Safety constraints honoured:** `DATABASE_URL` host = `localhost`; Stripe key prefix `sk_test_`; no destructive deletes; no Resend sends; no live Stripe charges.

---

## Step 1 — Local setup

### What worked

- Node `v20.20.2`, npm `11.12.1`; `npm install` succeeded.
- Local Postgres 16 accepting connections; DB `salonflow` already populated (3 tenants: `super-admin`, `lona`, `shayanzareiy-teststrip`).
- `.env.local` points at **localhost** and Stripe **test** keys (`sk_test_…`).
- `npx tsc --noEmit` → **0 errors**.
- `npm test` → **128/128** unit tests pass (timezone, availability, conflict-check, emails, etc.).
- `npm run build` → **success**; Next reports `ƒ Proxy (Middleware)` from `proxy.ts` (Next 16 rename of middleware — correct per docs).
- `npm run dev` serves marketing (`/`, `/pricing`, `/signup`, `/book-demo`, `/login`, `/privacy`) and booking (`/book` … `/book/confirm` with query params).
- Exclusion constraint `bookings_no_overlap` is present and fires (SQL probe: overlapping insert → `23P01`, rolled back).

### Broken / outdated / undocumented

| Issue | Evidence |
|-------|----------|
| **No `.env.example` / setup README** | Stock `README.md` is create-next-app boilerplate. Required env vars only discoverable by grepping code + reading runbooks. |
| **No migrate runner in repo** | `db/migrations/public/001–020` exist, but nothing documents how to apply them; no npm script. |
| **Schema drift: many tables exist in local DB but not in versioned migrations** | Present in DB, **missing** from `db/migrations/public/*.sql`: `reviews`, `gallery_items`, `service_categories`, `service_staff`, `notifications`, `notification_recipients`, `subscription_packages`, `package_entitlements`, `tenant_entitlement_overrides`, `staff_activity`. Fresh DB from migrations alone **cannot** run the app. |
| **Lint is red** | `npm run lint` exit **1**: **795 errors**, 6413 warnings (e.g. `@typescript-eslint/no-explicit-any` in `lib/auth-options.ts`). |
| **Prisma is installed but unused** | `@prisma/client` + `prisma` in `package.json`; no `schema.prisma`, no app imports. |
| **BETA_MODE=true** | `POST /api/stripe/checkout` returns **503** private-beta message — paid path blocked until flag flipped. |
| **`DEV_TENANT_SLUG=lona`** | On apex `localhost`, public `/book` resolves to tenant `lona` (dev-only). Easy to confuse with marketing host behaviour. |
| **Stale comment** | `lib/conflict-check.ts:20` still says exclusion constraint is “migration #022, pending”; it is **017** and applied. |

### Env vars observed in `.env.local` (names only)

`DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `NEXT_PUBLIC_APP_URL`, `DEV_TENANT_SLUG`, `BETA_MODE`, `NEXT_PUBLIC_BETA_MODE`, `RESEND_API_KEY`, Stripe secret + webhook + 6 price IDs, `INNGEST_*`, `BLOB_READ_WRITE_TOKEN`, `GOOGLE_PLACES_API_KEY`, Twilio WhatsApp trio, `NEXT_PUBLIC_SUPABASE_*` (unused by app SQL path — leftover from `SUPABASE_MIGRATION.md`).

---

## Step 2 — End-to-end flow walk

Legend: ✅ exercised · ⚠️ partial · ❌ broken/blocked · 🚫 not run (see Not verified)

### Marketing (apex `localhost:3000`)

| Flow | Status | Notes |
|------|--------|-------|
| Landing | ✅ | 200, SoloHub hero |
| Pricing | ✅ | 200 |
| Signup page | ✅ | 200, form renders |
| Trial start (submit signup) | 🚫 | Would email via Resend + WhatsApp notify |
| Book-demo page | ✅ | 200; copy typo **“See SoloHub inaction”** (missing space) |
| Privacy | ✅ on apex | 200; English-only; thin AVG content |

### Customer (tenant site)

| Flow | Status | Notes |
|------|--------|-------|
| Tenant site via `Host: lona.localhost:3000` | ✅ | Title `lona — Book online in Almere`; “Book an Appointment” present |
| `/book` → services | ✅ | 200; service links to `/book/staff?service=…` |
| `/book/staff` | ✅ | 200 with `service` |
| `/book/time` | ✅ | 200 with service+staff |
| Availability API | ✅ | 8 slots for 2026-12-02; zoned `isoTime` + `wallClockTime` |
| `/book/confirm` | ✅ | Form fields: `tenant_id`, `service_id`, `staff_id`, `booked_at`, client fields; **no privacy link** |
| Submit booking + confirmation email | ✅ | 2026-12-04: `POST /api/bookings` → `{id}`; success `?booking=`; `EMAIL_MODE=log` outbox `Booking confirmed — Haircut at Demo Salon` (`tmp/outbox/…e2e-tester…`) |
| Double-book UI | ⚠️ | Constraint proven in SQL + unit tests; concurrent UI not exercised |

### Owner / Staff / Super-admin (authenticated)

| Flow | Status | Notes |
|------|--------|-------|
| Dashboard, calendar, services, staff, hours, publish, billing UI | 🚫 | Pages redirect to `/login`; no credentials available without guessing passwords |
| Staff portal | 🚫 | Same |
| Admin tenants/packages/leads/demo-bookings **pages** | ⚠️ | UI gated (redirect login) — but **many `/api/admin/*` routes have no auth** (see SEC-01) |

### Background / billing

| Flow | Status | Notes |
|------|--------|-------|
| Inngest reminders / reviews | ⚠️ code-only | Registered in `app/api/inngest/route.ts`; job bugs documented below |
| Stripe Checkout | ❌ blocked | BETA_MODE → 503 |
| Stripe portal | ⚠️ | Auth bypass confirmed; returned 400 only because `lona` has no `stripe_customer_id` |
| Trial expiry / unpaid lockout | ⚠️ code-only | Lazy gate in `proxy.ts` skips `/api`; publish can set `active` without subscription |

---

## Findings

Severity: **BLOCKER** = test client hits in week one, or data leak / double-book / wrong time. **HIGH** = before paid launch. **MEDIUM/LOW** = later.

Effort: **S** ≤ ~½ day · **M** ~1–3 days · **L** multi-day.

---

### BLOCKER

#### SEC-01 — Unauthenticated admin mutation APIs

**FIXED (2026-12-02, verified):** Every `/api/admin/**` handler calls `requireAdmin()`. Live unauth probes: lifecycle/access **401** (was **307**). Inventory live probe: all admin routes **401/403**.
- **Area:** Auth / Admin  
- **Evidence (pre-fix):** unauth admin mutations returned **307** and ran SQL.  
- **Impact:** Account takeover of any salon.  
- **Fix:** `requireAdmin()` with live DB `is_admin`.  
- **Effort:** S

#### SEC-02 — `getTenant()` treated as authentication

**FIXED (2026-12-02, verified):** Public APIs use `getPublicTenant()` (Host / DEV only); owner APIs use `requireOwnerTenant()` (`session.tenantId` only). Unauth curls with `x-tenant-slug` now **401** on clients/search, revenue, portal, account.
- **Area:** Tenant isolation  
- **Evidence (pre-fix):** no session + `x-tenant-slug` → full tenant object.  
- **Impact:** Anonymous control of salon APIs.  
- **Fix:** Split public vs owner resolution; never treat header slug as auth.  
- **Effort:** M

#### SEC-03 — `GET /api/tenants` leaks `password_hash` and secrets

**FIXED (2026-12-02, verified):** Route deleted. Live: **404** (was **200** with `password_hash`).
- **Area:** Auth / Data leak  
- **Evidence (pre-fix):** `SELECT *` via `getTenant()` returned secrets.  
- **Impact:** Offline password cracking; Stripe ID leak.  
- **Fix:** Delete route; explicit column lists.  
- **Effort:** S

#### SEC-04 — Anonymous account deletion (GDPR endpoint)

**FIXED (2026-12-02, verified):** `requireOwnerTenant()`. Live unauth DELETE **401** (was **200**, deleted `lona`).
- **Area:** Auth / GDPR  
- **Evidence (pre-fix):** confirm slug alone deleted the tenant.  
- **Impact:** Hard-delete any salon.  
- **Fix:** Owner session only.  
- **Effort:** S

#### SEC-05 — Anonymous Stripe Billing Portal session

**FIXED (2026-12-02, verified):** Portal uses `requireOwnerTenant()`. Live unauth **401** (was **400** “No billing account” after auth bypass).
- **Area:** Billing  
- **Evidence (pre-fix):** `getTenant()` alone passed auth.  
- **Impact:** Attacker opens portal for any subscribed salon.  
- **Fix:** Session-bound owner only.  
- **Effort:** S

#### SEC-06 — Unauthenticated booking mutation APIs

**FIXED (2026-12-02, verified):** manual/update/update-status/finalize/delete use `requireOwnerTenant()`. Live unauth manual **401** (was **400** Invalid phone).
- **Area:** Bookings / Auth  
- **Evidence (pre-fix):** unauth POST reached validation.  
- **Impact:** Forge/reschedule bookings.  
- **Fix:** Owner session + Host-scoped public create.  
- **Effort:** S–M

#### SEC-07 — Unauthenticated PII / business data APIs

**FIXED (2026-12-02, verified):** clients/search + reports/revenue unauth **401** (was **200** with PII/revenue JSON).
- **Area:** Tenant isolation  
- **Evidence (pre-fix):** live PII/revenue dumps with `x-tenant-slug`.  
- **Impact:** Customer PII dump.  
- **Fix:** `requireOwnerTenant()` on PII/business reads.  
- **Effort:** S

#### SEC-08 — `requireOwner` does not bind `tenant_id`

**FIXED (2026-12-02, verified):** Owner routes bind `guard.tenant.id`. Cross-tenant unit tests: update / update-status / delete / staff/update / services/[id] → **404** with foreign ids.
- **Area:** Tenant isolation  
- **Evidence (pre-fix):** form `tenant_id` trusted on several mutations.  
- **Impact:** Owner A mutates Owner B.  
- **Fix:** Ignore client `tenant_id`; session tenant only.  
- **Effort:** S

#### UX-01 — Successful public booking drops booking id

**FIXED (2026-12-04, verified):** `Accept: application/json` → `{ id }`; form navigates to `/book/success?booking=`. Success SELECT scoped `tenant_id` + no client PII. E2E: booking `5d746cd3-…` returned id; success 200 without `E2E Tester` / email in HTML; foreign UUID shows no calendar dates.
- **Area:** Customer booking  
- **Evidence (pre-fix):** opaque redirect dropped `?booking=`.  
- **Impact:** Generic success; no appointment details.  
- **Fix:** JSON `{ id }` + tenant-scoped success page.  
- **Effort:** S

#### DATA-01 — Migrations cannot rebuild production schema

**FIXED (2026-12-02, verified):** `022_baseline_missing_schema.sql` adds missing tables/columns; `npm run db:migrate` records `schema_migrations`. Proof: empty DB `salonflow_migrate_proof` applied 22 files (`applied=22 skipped=0`); then `npm test` + `npm run build` green. See `docs/local-setup.md`.

**Follow-up (2026-12-04):** Hand-applied DBs with empty `schema_migrations` fail on `001` — use `npm run db:migrate:mark-applied` then migrate. Proven by `npm run db:migrate:test-baseline` (plain migrate fails → mark 22 → migrate `applied=0 skipped=22`).
- **Area:** Ops / Production readiness  
- **Evidence (pre-fix):** tables/columns in live DB absent from 001–020.  
- **Impact:** Empty DB cannot boot the app.  
- **Fix:** Baseline migration + migrate runner + local-setup docs.  
- **Effort:** M

#### TX-01 — `pool.query("BEGIN")` is not a real transaction

**FIXED (2026-12-02, verified):** Every former `pool.query("BEGIN")` site (signup, reset-password, verify-email, admin/tenants, admin/packages, staff) now uses `pool.connect()` + try/finally `release()`. Grep for `pool.query("BEGIN")` returns none; remaining BEGIN calls use a checked-out `client`.
- **Area:** Correctness / Auth  
- **Evidence (pre-fix):** Shared pool BEGIN on several routes.  
- **Impact:** Partial commits under concurrency.  
- **Fix:** `pool.connect()` per transaction.  
- **Effort:** S–M

---

### HIGH

#### AUTH-01 — No rate limiting / CAPTCHA on public endpoints
- **Area:** Auth / Abuse  
- **Evidence:** Repo-wide search finds no rate-limit/captcha/turnstile/upstash. Affects login, signup, forgot-password, contact, demo-bookings, public bookings, reviews, uploads.  
- **Impact:** Credential stuffing, email bombing via Resend, slot-filling spam, Twilio WhatsApp cost on contact/signup.  
- **Fix:** Edge/WAF or Upstash limits + CAPTCHA on signup/contact/demo/book.  
- **Effort:** M

#### SEC-09 — Staff can hit owner APIs that only use `getTenant()`

**FIXED (2026-12-02, verified):** `requireOwnerTenant()` returns **403** for `isStaff` (`tests/unit/lib/require-owner-tenant.test.ts`). Owner probes in step 8 use no-session only; staff UI still limited to notifications / profile uploads / set-password.
- **Area:** Auth  
- **Evidence (pre-fix):** staff session + matching slug passed ownership header check.  
- **Impact:** Staff deletes salon / opens billing portal.  
- **Fix:** Central guard rejects `isStaff`.  
- **Effort:** S

#### SEC-10 — Stored XSS via JSON-LD

**FIXED (2026-12-04, verified):** `serializeJsonLd` escapes `<` → `\u003c`; admin/owner URL fields reject non-http(s). Unit: `tests/unit/lib/json-ld-serialize.test.ts`.
- **Area:** Security  
- **Evidence (pre-fix):** unescaped `JSON.stringify` into `dangerouslySetInnerHTML`.  
- **Impact:** Stored XSS on public site.  
- **Fix:** `\u003c` serialize + URL validation.  
- **Effort:** S

#### CON-01 — Create path does not re-validate working hours / slot grid

**FIXED (2026-12-04, verified):** Public `POST /api/bookings` calls `isOfferedAvailableSlot` (computeSlots membership). E2E: `2026-12-08T02:00:00.000Z` → **400** “not available”. **Manual owner bookings intentionally skip hours/grid** (dashboard walk-ins / overtime; EditBookingForm preserves out-of-hours times) but now enforce `service_staff`. Tests in `availability.test.ts`.
- **Area:** Conflict / Availability  
- **Evidence (pre-fix):** create only conflict-checked.  
- **Impact:** Crafted client books closed hours.  
- **Fix:** `isOfferedAvailableSlot` on public create; manual hours override kept.  
- **Effort:** M

#### CON-02 — Arbitrary `status` bypasses exclusion constraint

**FIXED (2026-12-04, verified):** Whitelist already present; `update-status` now `findConflictingBooking` on reactivate to confirmed/pending and maps `isExclusionViolation` → **409**. Contract test in `conflict-check.test.ts`.
- **Area:** Conflict  
- **Evidence (pre-fix):** reactivation without conflict/409 mapping.  
- **Impact:** Re-open over another booking → 500/overlap.  
- **Fix:** Conflict-check + 409 on reactivation.  
- **Effort:** S

#### TZ-01 — Reminder job filters on legacy `booked_at`

**FIXED (2026-12-04, verified):** Reminders filter `booking_start_utc`; reviews `booking_end_utc`; flags only when `sendEmail` returns true. `tests/unit/jobs/reminder-job-tz.test.ts`.
- **Area:** Timezone / Jobs  
- **Evidence (pre-fix):** `booked_at` window; flags on failed send; reviews off start.  
- **Impact:** Missed reminders; mid-appointment reviews.  
- **Fix:** UTC columns + success-gated flags.  
- **Effort:** S

#### TZ-02 — Browser-local “today” in TimeSlotPicker

**FIXED (2026-12-04, verified):** Server passes `todayInZone(salonZone)`; grid via `monthGridYmd`. Tests cover June 2026 Amsterdam grid + Pacific/Amsterdam today helpers (`timezone.test.ts`).
- **Area:** Timezone  
- **Evidence (pre-fix):** browser `Date` for today/grid.  
- **Impact:** Wrong day for cross-zone customers.  
- **Fix:** Salon-zone YMD from server + helpers.  
- **Effort:** M

#### BILL-01 — Trial/subscription lockout incomplete; publish grants forever-active
- **Area:** Billing  
- **Evidence:** `proxy.ts:74+` only gates some page paths; skips `/api`. `tenant_status==='active'` without requiring subscription in `canAccessPublicWebsite` (`lib/tenant.ts:99-100`). Admin `website-status` sets `active` on publish (code review). Dashboard “trialing” banner can key off `trial_ends_at` even after paid provision (`jobs/provisioning.job.ts` leaves trial dates).  
- **Impact:** Free forever access; expired trials keep API; paying customers see wrong trial UI.  
- **Fix:** Single entitlement helper (trial valid XOR active subscription); gate APIs; decouple website_status from tenant_status.  
- **Effort:** M

#### BILL-02 — BETA_MODE blocks Stripe Checkout
- **Area:** Billing  
- **Evidence:** Live `POST /api/stripe/checkout` → 503 beta message; `.env.local` `BETA_MODE=true`.  
- **Impact:** Cannot run Stripe test-runbook Phase 1 checkout until flag is false in that environment.  
- **Fix:** Explicit env per environment; document in `.env.example`.  
- **Effort:** S

#### GDPR-01 — No privacy notice on booking form; consent not stored
- **Area:** GDPR  
- **Evidence:** Confirm page HTML has no `/privacy` link. `app/(booking)/privacy/page.tsx:9-10` redirects away on tenant hosts. Signup accepts `marketingOptIn` in type (`signup/route.ts:18`) but insert path does not persist terms/marketing consent (payload fields unused after parse).  
- **Impact:** AVG Art. 13 risk for NL salons collecting name/email/phone; no proof of consent.  
- **Fix:** Tenant-aware privacy/processor notice + booking checkbox; store consent version/timestamp; stop redirecting privacy on tenant sites (or serve a short notice).  
- **Effort:** M

#### OPS-01 — No error monitoring
- **Area:** Production readiness  
- **Evidence:** `app/error.tsx:18` comments “Log to Sentry when you add one”; no Sentry dependency; `GO_LIVE_TEST_PLAN.md` pre-flight requires it.  
- **Impact:** First-client failures are invisible until they email you.  
- **Fix:** Sentry (or equivalent) + `global-error.tsx` + `instrumentation.ts`.  
- **Effort:** M

#### UX-02 — Dashboard shows fabricated growth percentages
- **Area:** Owner UX / Trust  
- **Evidence:** `app/(dashboard)/dashboard/page.tsx` hardcoded “+12%”, “+8%”, “+23%”, “+18%” (code review).  
- **Impact:** Salon thinks metrics are real → trust collapse when noticed.  
- **Fix:** Remove or compute real deltas.  
- **Effort:** S

#### I18N-01 — Public salon website + emails largely English-only
- **Area:** i18n  
- **Evidence:** Tenant templates / `(booking)/page.tsx` hardcode English section titles; booking emails use English copy with `nl-NL` dates. Catalog covers marketing/partial dashboard only.  
- **Impact:** Dutch salons ship an English site/emails to local customers.  
- **Fix:** Catalog for public site + email locale parameter (tenant default).  
- **Effort:** L

---

### MEDIUM

| ID | Area | Evidence | Impact | Fix | Effort |
|----|------|----------|--------|-----|--------|
| AUTH-02 | Sessions | JWT 30d (`lib/auth-options.ts`); no version bump on password change / staff revoke | Stolen/revoked sessions linger | `sessionsValidAfter` / shorter maxAge | M |
| AUTH-03 | Passwords | `settings/password`, `staff/set-password` miss min-length that signup enforces | Weak passwords | Shared validator | S |
| AUTH-04 | Staff identity | Login `WHERE LOWER(email)` without tenant uniqueness (`auth-options.ts`) | Ambiguous staff login across salons | Unique `(tenant_id, lower(email))` | M |
| AUTH-05 | Open redirect | `bookings/update-status` `redirect` form field; `settings/password` `redirect_to` | Phishing off solohub.nl | `safeRedirect()` | S |
| AUTH-06 | Validation | Public bookings/demo/reviews weak email/UUID/status checks | 500s, review cross-tenant, demo races | Zod (or similar) on public routes | M |
| AUTH-07 | Email HTML | cancel/update-status interpolate names unescaped | HTML injection into owner inbox | Reuse `esc()` | S |
| AUTH-08 | Webhooks | Resend webhook unsigned; Twilio stub accepts all | Fake inbound rows / noise | Verify signatures | S |
| TZ-03 | Dashboard clocks | Several `toLocale*` without `timeZone` (dashboard hero date, some labels); calendar week uses browser zone (`CalendarView.tsx`, `StaffCalendarGrid.tsx`) | Wrong “today” near midnight / travel | Always pass salon zone / YMD math | M |
| TZ-04 | Legacy reads | `customers/page.tsx`, `staff/page.tsx`, `service-detail.ts` still reference `booked_at` | Breaks when column dropped | Switch to `booking_start_utc` | S |
| TZ-05 | Writes | `bookings/update/route.ts` still SETs `booked_at` | Violates AGENTS write rule | Rely on trigger only | S |
| CON-03 | Availability mismatch | Availability ignores `service_staff` / bookable flags that create enforces | Empty UX: slots shown then 400 | Align filters | M |
| UX-03 | 409 UX | **FIXED 2026-12-04:** confirm form on 409 → `/book/time?conflict=1&service=&staff=`; banner on time page. | — | — | S |
| UX-04 | Login verify | `VerifyEmail` mapped to invalid credentials (`LoginPageClient`) | Unverified owners stuck | Dedicated message + resend | S |
| UX-05 | Empty/loading | No `loading.tsx` / `global-error.tsx`; NaN pagination (`?page=abc`) | Blank navigations / 500 | Skeletons + clamp page | M |
| MOB-01 | Booking mobile | Small day cells / 32px arrows / no sticky Continue (`TimeSlotPicker`) | Missed taps on iPhone | 44px targets, sticky CTA | S |
| GDPR-02 | Erasure incomplete | Account delete doesn’t clear Vercel Blob; no end-customer erase/export | Incomplete Art. 17 | Blob cleanup + client tools | M |
| OPS-02 | Security headers | No CSP/HSTS/frame/referrer in `next.config.ts` | Baseline hardening gap | `headers()` | S |
| OPS-03 | Inngest signing | Relies on `INNGEST_SIGNING_KEY` being set in prod | Unauthenticated job trigger if missing | Fail closed if unset | S |
| BILL-03 | Stripe states | `incomplete_expired` / `paused` not mapped to suspended | Stay “active” unpaid | Map in webhook | S |
| DEAD-01 | Dead deps | Prisma unused; stubs `lib/provisioner.ts`, `lib/db-tenant.ts`, `services/*.ts`, BullMQ `jobs/queue.ts` | Confusion / supply-chain noise | Remove | S |
| COPY-01 | Marketing | “See SoloHub inaction” on book-demo | Unprofessional first impression | Fix copy | S |
| AUTH-09 | Demo bookings | `PATCH /api/demo-bookings/[id]` gated only by UUID (`MainSiteDemoConfirmationPage`); no random capability token | Anyone who learns/guesses id can edit prep fields | Issue unguessable token at create; require it on PATCH | S |

---

### LOW

| ID | Area | Evidence | Impact | Fix | Effort |
|----|------|----------|--------|-----|--------|
| DEAD-02 | Debug | `app/api/debug/availability/route.ts` open when `NODE_ENV≠production` | Staging leak of bookings | Delete | S |
| DEAD-03 | Stub page | `app/(booking)/my-bookings/page.tsx` empty | SEO junk | Remove/noindex | S |
| I18N-02 | Defaults | `DEFAULT_LOCALE=en`, no Accept-Language | NL visitors see EN first | Detect or default `nl` for `.nl` | S |
| TZ-06 | GCal link | **FIXED 2026-12-04:** uses `booking_end_utc`; E2E dates `20261208T080000Z/20261208T083000Z`. | — | — | S |
| CON-04 | Comment drift | conflict-check still cites migration 022 | Misleads maintainers | Edit comment | S |
| JOB-01 | Reminder windows | Booking created inside 24h window gets immediate “tomorrow” mail | Annoyance | Skip if created inside window | S |
| LINT-01 | Lint debt | 795 eslint errors | CI signal useless if ignored | Fix gradually / tighten CI | L |

---

## What is already solid

- Timezone library + unit tests (`lib/timezone.ts`, `tests/unit/lib/timezone.test.ts`).
- Overlap predicate aligned across app helper, availability minute math, and GiST exclusion (`017`) — SQL probe confirmed `23P01`.
- Public booking API rejects unzoned ISO (`isoHasExplicitZone`).
- Main booking confirmation/reminder email templates pass `timeZone` + `formatWithZoneLabel`.
- Next 16 `proxy.ts` naming matches current docs.
- Typecheck clean; unit tests green; production build succeeds.
- Local env correctly on localhost + Stripe test keys for this machine.

---

## Not verified

| Item | Reason |
|------|--------|
| Owner login → full dashboard onboarding / branding / publish / manual booking / cancel / no-show / gallery / reports | No passwords available; would not reset/break existing accounts |
| Staff portal schedule as staff user | Same |
| Super-admin UI (pages) after login | Same — **API** unauth holes were verified instead |
| Signup → verify-email → trial | Would send Resend + Twilio WhatsApp to real ops numbers |
| Public booking **submit** + confirmation email delivery | Would send via Resend; SPF/DKIM/DMARC not checked from this machine |
| Inngest cron actually firing in this env | Dev server up; Inngest cloud sync / keys not exercised end-to-end |
| Stripe Checkout / portal / webhooks happy path | `BETA_MODE` blocks checkout; no `stripe listen` run this session |
| Trial expiry lockout in browser | Requires manipulating tenant rows + logged-in session |
| Production DNS `*.solohub.nl`, SSL, Vercel header trust (`x-forwarded-host` / `x-tenant-slug` stripping) | Local only |
| Whether Vercel production has migrations beyond repo | Local DB proves drift exists somewhere |
| Next.js layout-skip auth edge cases (SEC layout-only gates) | Needs authenticated browser harness |
| Email deliverability (SPF/DKIM/DMARC for `solohub.nl`) | Needs DNS/mxtoolbox from production domain |
| Cookie consent legal sufficiency | Legal call; cookies appear mostly necessary + Vercel Analytics |
| `scripts/test-dst.ts` / `test-concurrent-bookings.ts` | Not executed this session (unit suite covers related lib code) |
| Mobile Safari / Android Chrome real devices | No device lab; mobile notes from code only |
| Password hashes strength / whether test accounts use known passwords | Intentionally not attacked |

---

## Prioritised go-live checklist (BLOCKERs first)

Fix in this order before giving any real salon a test account:

1. **SEC-01** — Auth-gate **all** `/api/admin/**` mutations (`requireAdmin`).  
2. **SEC-03** — Delete/lock down `GET /api/tenants`; stop returning `password_hash` (and stop `SELECT *` in `getTenant`).  
3. **SEC-02 + SEC-04 + SEC-05 + SEC-07 + SEC-09** — Split public vs session tenant resolution; lock account delete, billing portal, clients/search, reports, settings writes, finalize, etc. behind owner session + `!isStaff`.  
4. **SEC-06 + SEC-08** — Auth + bind `tenantId` from session on manual/update/update-status/delete/staff mutations.  
5. **SEC-10** — Escape JSON-LD.  
6. **TX-01** — Fix all `pool.query("BEGIN")` to `pool.connect()` transactions (especially signup/reset).  
7. **UX-01** — Return booking id to success page.  
8. **CON-01 + CON-02** — Re-validate slots server-side; whitelist statuses; 409 on status reactivation races.  
9. **DATA-01** — Commit missing migrations so a empty DB matches reality; document migrate steps + `.env.example`.  
10. **AUTH-01** — Rate-limit + CAPTCHA on public write endpoints before inviting outsiders.  
11. **TZ-01 + TZ-02** — Reminder job column + send flags; salon-zone date picker.  
12. **BILL-01 + BILL-02** — Correct lockout/entitlement rules; decide BETA_MODE per environment.  
13. **GDPR-01 + OPS-01 + UX-02** — Booking privacy/consent, Sentry, remove fake dashboard %.  

**Then** re-run `GO_LIVE_TEST_PLAN.md` P0 with a disposable test tenant, Stripe CLI (`sk_test_` + `stripe listen`), and a catch-all test inbox (or Resend test mode) — still not a paying salon.

---

## Suggested retest script (after fixes)

1. Fresh DB: apply full migrations → `npm run build` → `npm test`.  
2. Curl: every former SEC-* URL must return **401/403** without session.  
3. Authenticated owner: happy-path book (public) + manual book + double-tab 409.  
4. Stripe test checkout with `BETA_MODE=false` locally only.  
5. Confirm success URL includes booking id and email content shows salon zone label.  
6. Inngest: force reminder window with a SQL-inserted future booking; assert flag flips only after successful send.  

---

*End of audit. Application code was not modified; only this file was added.*
