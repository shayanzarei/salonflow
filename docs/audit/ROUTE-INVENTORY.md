# API route inventory (SEC-01…SEC-09) — FINAL

**Branch:** `fix/sec-01-09-auth-guards`  
**Status:** Applied (2026-12-02)

## Guards

| Helper | Rule |
|--------|------|
| `getPublicTenant()` | Host subdomain (+ `DEV_TENANT_SLUG` in dev). Never `x-tenant-slug`. Safe columns only. |
| `requireOwnerTenant()` | `session.tenantId` only; rejects staff + admin. |
| `requireAdmin()` | Session + live DB `tenants.is_admin`. |

## Classification legend

| Class | Meaning |
|-------|---------|
| **public** | No session (or dual path noted). |
| **owner** | `requireOwnerTenant()`. |
| **staff** | Staff session scoped to `staffId`. |
| **owner+staff** | Session; role limits apply. |
| **admin** | `requireAdmin()`. |
| **webhook** | Platform signature / Inngest. |
| **deleted** | Removed from tree. |

## Inventory (79 live route files)

| Path | Method(s) | Class | Guard / notes |
|------|-----------|-------|---------------|
| `/api/address/suggest` | GET | public | |
| `/api/admin/leads/export` | POST | admin | `requireAdmin()` |
| `/api/admin/leads/search` | POST | admin | `requireAdmin()` |
| `/api/admin/packages` | POST | admin | `requireAdmin()` |
| `/api/admin/sections` | POST | admin | `requireAdmin()` |
| `/api/admin/stripe/pending-claims` | GET | admin | `requireAdmin()` — pending Stripe claims |
| `/api/admin/stripe/provision` | POST | admin | `requireAdmin()` |
| `/api/admin/subscriptions/[id]` | GET | admin | `requireAdmin()` |
| `/api/admin/tenant-entitlements` | POST | admin | `requireAdmin()` |
| `/api/admin/tenants` | POST | admin | `requireAdmin()` |
| `/api/admin/tenants/[id]` | DELETE | admin | `requireAdmin()` |
| `/api/admin/tenants/access` | POST | admin | `requireAdmin()` |
| `/api/admin/tenants/branding` | POST | admin | `requireAdmin()` |
| `/api/admin/tenants/business` | POST | admin | `requireAdmin()` |
| `/api/admin/tenants/contact` | POST | admin | `requireAdmin()` |
| `/api/admin/tenants/content` | POST | admin | `requireAdmin()` |
| `/api/admin/tenants/lifecycle` | POST | admin | `requireAdmin()` |
| `/api/admin/tenants/opening-hours` | POST | admin | `requireAdmin()` |
| `/api/admin/tenants/professional-content` | POST | admin | `requireAdmin()` |
| `/api/admin/tenants/seo` | POST | admin | `requireAdmin()` |
| `/api/admin/tenants/template` | POST | admin | `requireAdmin()` |
| `/api/admin/tenants/template-copy` | POST | admin | `requireAdmin()` |
| `/api/admin/tenants/website-status` | POST | admin | `requireAdmin()` |
| `/api/admin/uploads` | POST | admin | `requireAdmin()` — ProfessionalContentForm |
| `/api/admin/website-preview` | GET | admin | `requireAdmin()` — signed redirect onto a draft or pending site |
| `/api/auth/[...nextauth]` | GET, POST | public | NextAuth |
| `/api/auth/forgot-password` | POST | public | |
| `/api/auth/resend-verification` | POST | public | |
| `/api/auth/reset-password` | POST | public | |
| `/api/auth/verify-email` | GET | public | |
| `/api/availability` | GET | public | `getPublicTenant()` |
| `/api/billing/claims` | GET | owner | Pending claims for this tenant |
| `/api/billing/claims/link` | POST | owner | Link pending Stripe claim |
| `/api/billing/payments` | GET | owner | |
| `/api/bookings` | POST | public | Host tenant; 400 on tenant_id mismatch; service/staff scoped |
| `/api/bookings/availability` | GET | owner | |
| `/api/bookings/cancel` | POST | public | Token-gated |
| `/api/bookings/delete` | POST | owner | |
| `/api/bookings/finalize` | POST | owner | |
| `/api/bookings/manual` | POST | owner | |
| `/api/bookings/update` | POST | owner | |
| `/api/bookings/update-status` | POST | owner | |
| `/api/categories` | GET, POST | owner | |
| `/api/categories/delete` | POST | owner | |
| `/api/clients/search` | GET | owner | |
| `/api/clients/[id]` | POST | owner | contact update; staff and other tenants get 404 |
| `/api/clients/[id]/export` | GET | owner | JSON of the client, bookings, and notes |
| `/api/clients/[id]/delete` | POST | owner | deletes notes, clears contact fields, keeps bookings |
| `/api/client-notes` | GET, POST | owner+staff | tenant-scoped; staff only for clients they have booked |
| `/api/client-notes/[id]` | PATCH, DELETE | owner+staff | staff may change only their own notes |
| `/api/contact` | POST | public | |
| `/api/dashboard/website/submit` | POST | owner | |
| `/api/demo-bookings` | GET, POST | public | |
| `/api/demo-bookings/[id]` | GET, PATCH | public | UUID + whitelist + 2000-char caps |
| `/api/gallery` | GET, POST | owner | |
| `/api/gallery/delete` | POST | owner | |
| `/api/inngest` | GET, POST, PUT | webhook | |
| `/api/locale` | POST | public | |
| `/api/notifications` | GET | owner+staff | Staff: own staffId only |
| `/api/notifications/read` | POST | owner+staff | Staff: own only |
| `/api/reports/revenue` | GET | owner | |
| `/api/reviews` | POST | public | Token-gated |
| `/api/services` | POST | owner | |
| `/api/services/[id]` | GET, PATCH, DELETE | owner | |
| `/api/services/delete` | POST | owner | |
| `/api/services/update` | POST | owner | |
| `/api/settings` | GET, POST | owner | |
| `/api/settings/account` | DELETE | owner | |
| `/api/settings/opening-hours` | GET, POST | owner | |
| `/api/settings/password` | POST | owner | |
| `/api/signup` | POST | public | |
| `/api/staff` | POST | owner | |
| `/api/staff/delete` | POST | owner | |
| `/api/staff/hours` | GET, POST | owner | |
| `/api/staff/revoke-portal` | POST | owner | |
| `/api/staff/send-setup-email` | POST | owner | |
| `/api/staff/set-password` | POST | staff | |
| `/api/staff/update` | POST | owner | |
| `/api/stripe/checkout` | POST | public **or** owner | Session → `client_reference_id`; public rate-limited |
| `/api/stripe/checkout/session` | GET | public | Generic status only; idempotent provision |
| `/api/stripe/portal` | POST | owner | |
| `/api/uploads` | POST | owner+staff | purpose limits; MIME+size |
| `/api/webhooks/resend` | POST | webhook | |
| `/api/webhooks/stripe` | POST | webhook | |
| `/api/webhooks/twilio` | POST | webhook | |

## Deleted

| Path | Reason |
|------|--------|
| `/api/tenants` | SEC-03 password_hash leak |
| `/api/debug/availability` | Unauthenticated debug |

## Stripe provisioning summary

- Owner checkout stamps `client_reference_id = tenant.id`; webhook attaches by that id only.
- No-session + email matches owner/staff → `stripe_pending_claims` (no auto-attach); ops + owner notified; link via `/api/billing/claims/link` + `requireOwnerTenant()`.
- No match → create tenant + setup email.
- Idempotency: `stripe_provisioned_sessions` PK on checkout session id; `pool.connect()` transactions (TX-01).
- Migration: `db/migrations/public/021_stripe_pending_claims.sql`.

## Auth probe — before / after (unauthenticated)

Captured with `node scripts/probe-route-auth.mjs` against local `http://localhost:3000`.
Re-verified 2026-12-02 after SEC pass + inventory live probe (all non-public inventoried routes → 401/403).

| Probe | Before | After |
|-------|--------|-------|
| `GET /api/tenants` | **200** (password_hash leak) | **404** (deleted) |
| `GET /api/clients/search?q=a` | **200** (PII) | **401** |
| `GET /api/reports/revenue` | **200** | **401** |
| `POST /api/stripe/portal` | **400** (auth passed; no billing) | **401** |
| `POST /api/bookings/manual` | **400** (Invalid phone) | **401** |
| `POST /api/admin/tenants/lifecycle` | **307** (ran then redirected) | **401** |
| `POST /api/admin/tenants/access` | **307** | **401** |
| `DELETE /api/settings/account` | **200** (deleted tenant `lona`) | **401** |
| `GET /api/admin/stripe/pending-claims` | n/a (new) | **401** |
| `GET /api/billing/claims` | n/a (new) | **401** |
| `GET /api/debug/availability` | (existed) | **404** (deleted) |
