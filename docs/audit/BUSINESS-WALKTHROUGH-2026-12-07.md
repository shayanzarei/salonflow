# SoloHub business walkthrough, 2026-12-07

Exploratory test of the running app (local, seeded DB, `EMAIL_MODE=log`, Stripe test keys) as every role: prospect, customer, new owner, existing owner, staff, super-admin. The focus is business impact, not code coverage. Evidence is a reproduction path or a file.

Priorities:
- **P0**: fix before any real business gets an account.
- **P1**: fix before inviting more than a handful of businesses.
- **P2**: polish.

Working-tree note: BW-01 fixed on `cursor/bill01-website-approval` (website approval no longer writes `tenant_status`). Later BW batches not started.

---

## P0

### BW-01: Approving a trial business hides its site and locks the owner out — FIXED (2026-12-07)
- Repro re-run: signup → setup → publish → admin approve → `tenant_status=trial` / `website_status=published`; public site 200 (`BW01 Salon … — Book online in Amsterdam`); owner lands on `/dashboard` (not billing). Admin copy no longer says publishing promotes trial to active. Proof: `tmp/bill01-artifacts/bw01-public-live.png`, `bw01-owner-dashboard.png`.

### BW-02: During private beta, a trial ending locks a business out with no way to pay — FIXED (2026-12-07)
- Verified: approved + `trial_ends_at` past → public 200 + owner `/dashboard`; unapproved expired → `/settings/billing?expired=1`; admin list shows "Beta access"; entitlement helper tests cover beta on/off.

### BW-02b: One beta switch — FIXED (2026-12-07)
- Verified: with `BETA_MODE=false`, `/pricing` shows Get Started and checkout opens Stripe test Checkout (200). Owner billing shows Choose a plan, an enabled plan, and Subscribe, with no "Paid plans open after the beta". Restored `BETA_MODE=true`; pricing cards are "Join the beta" again. `NEXT_PUBLIC_BETA_MODE` is no longer read.

### BW-03: Billing page shows contradictory states at once — FIXED (2026-12-07)
- Verified: `resolveAccessState` drives one billing banner; approved beta shows only beta (no trial/expired); unapproved trial shows days left; plan cards disabled with “Paid plans open after the beta”; approved beta dashboard has no trial banner. Screenshots `tmp/bill01-artifacts/bw03-*.png`.

### BW-04: Claims the product or company cannot back up — FIXED (2026-12-07)
- Verified: `/`, `/signup`, `/login`, `/pricing`, `/contact`, `/book-demo` pages show none of the old claims (Playwright body scan). Pricing comparison hides custom domain / SLA / account manager. Leftover admin entitlement labels kept in `config/packages.ts` for ops only.

### BW-04b: Remaining claims — FIXED (2026-12-07)
- Verified: `/faq` en and nl no longer mention EU servers or a DPA; `/privacy` §1.3 (en and nl) says we follow the AVG/GDPR and links to the contact page. `/pricing` comparison has no Custom domain, SLA, or account-manager rows. `/book-demo` offers only General Overview and Reminders & reviews. Trial warning email lists the booking site, 48h/24h/2h reminders, review requests, and the staff portal (that template is still English-only; full email translation is BW-09). Legacy `billing_invoicing` renders as "General demo".

### BW-05: Dead links — FIXED (2026-12-07)
- Verified: `/terms` 200 (draft placeholders); footer blog link removed; signup terms → `/terms`; dashboard Help → `/contact` 200. Other crawl note: footer social icons still `href="#"`.

### BW-05b: Footer social icons — FIXED (2026-12-07)
- Verified: homepage footer has no Instagram/Facebook/YouTube icons and no `href="#"`. Resources lists FAQs and Contact only (no Blog) in en. Unused `footer.blog` strings removed from en and nl.

### Chore: ESLint ignores local agent worktrees — DONE (2026-12-07)
- Verified: `npm run lint` exits 0 after `.claude/**` was added to the ignores.

### BW-06: Demo booking shows fake data and accepts past times — FIXED (2026-12-07)
- Verified: confirmation shows real date/time + Jitsi label; GET marks today’s past slots unavailable; POST `09:00` today → 400. Screenshot `tmp/bill01-artifacts/bw06-confirmation.png`.

### BW-07: Public salon site shows setup leftovers to customers — FIXED (2026-12-07)
- Verified: `studio-test-almere.localhost:3000` — no “Add a hero image”, no 0+/0.0 stats; empty reviews/gallery hidden; hero shows brand gradient + salon name. Seeded `lona` still shows Happy Clients when data exists. Screenshots `tmp/bill01-artifacts/bw07-*.png`.

### BW-08: Approval flow gives nobody the information they need
- Owner email on approve, on send-back, and on submit, plus the required draft note, were already in BW-01 (`ef97568`). Submit re-checked 2026-12-07: POST `/api/dashboard/website/submit` as the owner writes an outbox email, subject “Your site is in review” with `NEXT_LOCALE=en` and “Je website is in review” with `nl`. Tenant status restored to published. No new email code.
- Admin preview — FIXED (2026-12-07). Verified: on draft `shayanzareiy-teststrip.localhost:3000`, logged-out and owner `?preview=1` stay "Website coming soon". Admin `?preview=1` and the Preview site button (draft and pending) show the site, the bar "Preview — not public" (nl: "Voorbeeld — niet openbaar"), and `noindex, nofollow`.
- Admin overview — FIXED (2026-12-07). Verified on `/admin`: "Salon booking revenue" is €140.00 (confirmed booking prices), pending approvals is 0 and links to `/admin/tenants?status=pending_approval`, trials ending in 7 days is 0 with the window end shown in Europe/Amsterdam ("Through 14 Dec 2026"), and "MRR (paid plans)" is €0.00. Dutch labels match with `NEXT_LOCALE=nl`.
- Tenant list — FIXED (2026-12-07). Verified on `/admin/tenants`: columns Trial ends (Europe/Amsterdam date), Access (Paid / Trial N days / Beta access / Expired; nl: Betaald, Proefperiode N dagen, Bètatoegang, Verlopen), and Waiting since (date plus “waiting 3h” on a pending row, then restored). Template filter label is “Signature (current)”. The stored id stays `signuture` so existing rows do not need a migration.

---

## P1

### BW-16: Public site default copy assumes a beauty salon — FIXED (2026-12-07)
- No business-type field on tenants, so one neutral set is used for every practice (en + nl via the locale cookie).
- Verified: `studio-test-almere.localhost:3000` (empty template fields) shows “Book an appointment” in en and “Maak een afspraak” / “Diensten” / “Klaar om te boeken?” with `NEXT_LOCALE=nl`. Page text has no “Premium Beauty”, luxury treatments, or “Expert Stylists”.

### BW-18: Client records and notes — FIXED (2026-12-07)
- A salon has one client record. New bookings match an existing client by email (ignoring case), then by phone. Notes can be linked to a visit and a service and show on the next visit. Notes can contain health data. Export and delete on the client page include those notes.
- Verified on `studio-test-almere`: two bookings for Anna Case (`Anna.Case.bw18@example.com` and `anna.case.bw18@example.com`, 10 Dec 2026 09:00 and 11:00) created one client. A note on the 09:00 visit ("Colour 7.1 + 6% developer, 30 min") is visible on the 11:00 booking as the owner and in the staff portal. The public site, confirm, success, cancel, and review pages do not show it.
- Customers list (2026-12-07): a future booking is the next appointment, not a visit, and spend stays €0 until the visit is past. Two clients both named Anna Case open different detail pages. Saving another client's email shows "This email belongs to BW17 Check" and does not save. Pinning the note shows it on the booking and in the staff portal. At 375px the detail page does not scroll sideways; at 1920px the profile and notes sit in two columns. A deleted client still returns 404.
- Unit tests: email/phone matching, backfill grouping, staff cannot edit another staff member's note, another tenant gets 404, delete clears contact fields and notes.

### BW-17: Flexible appointment start times — FIXED (2026-12-07)
- Start times step by the salon's interval (default 15 minutes; or 30, 60, or the service length). A service buffer blocks the calendar after the appointment and stays inside working hours. It is not shown to clients. Owners can skip the buffer on a manual booking; a real overlap still conflicts.
- Verified: Sportmassage (60 min) on `studio-test-almere.localhost:3000` for 8 Dec 2026 offers 9:15 and 9:30. After booking 9:30, 9:00, 9:15, 10:00 and 10:15 are taken and 10:30 is offered. The time grid is 4 columns at 1280px and 3 columns at 375px.

### BW-09: Customers and owners in the Netherlands get English
- The public salon homepage is always English, even with `NEXT_LOCALE=nl` ("Premium Beauty Experience", "Book online in Almere").
- The booking flow has Dutch strings but only via cookie. The default is English and there is no switch on the public site.
- Customer and owner emails: English text with Dutch dates ("maandag 7 december 2026 at 17:00 CET").
- 12-hour times (5:00 PM) on public pages, dashboard and staff portal. Dutch users expect 17:00.
- In NL mode: billing page body, pricing plan descriptions/features and the forgot-password success message are still English.
- Fix: default locale `nl` for tenant sites and customer emails (tenant setting, fallback nl); translate the public template; 24-hour clock for `nl`.

### BW-10: Done / No-show is hard to find
- Only `/reports` has Done / No-show. Booking edit offers Confirmed / Pending / Cancelled only.
- Today's finished appointments stay "confirmed" on the calendar and dashboard with no prompt.
- Staff can't mark them.
- Fix: Done / No-show on the booking detail page, on calendar items once the end time has passed, and a dashboard prompt "N appointments to close out".

### BW-11: Owner's own reschedule sends the owner a "New booking!" email
- Rescheduling via the booking edit sends the owner and staff the new-booking template ("A new booking has just been confirmed"). The customer's "Booking updated" email is correct and shows old → new time.
- Fix: a proper "booking changed" template for owner/staff, and skip emailing the person who made the change.

### BW-12: Numbers that are wrong or fake
- Dashboard cards show hardcoded +12% / +8% / +23% / +18% (UX-02).
- Customers: future and cancelled bookings count as visits and spend. "Last visit: Dec 12, -5 days ago". Everyone is "New".
- Revenue: dashboard €105 (confirmed incl. future) vs Reports €35 (completed only). Pick one definition: completed = revenue, future = "expected".
- Bookings list shows the raw value "No_show".

### BW-13: Plan limits with no upgrade path
- Solo plan: Staff page says "Staff limit reached (1)" while listing 2 members (owner counted?). `/staff/new` silently redirects back.
- Fix: clarify whether the owner counts; show an "Upgrade to Hub" action where the limit blocks.

### BW-14: Staff portal gaps
- Pending bookings don't appear (seeded pending on Dec 9 missing), though the slot is blocked.
- Appointment detail has no client phone; no Done / No-show.
- Today's finished appointments are still listed under "Upcoming".
- No EN/NL switch (owner dashboard has one).

### BW-15: Bugs found in passing
- Hydration error on `/dashboard`: `Button asChild` wrapping the WhatsApp `<a>` (`app/(dashboard)/dashboard/page.tsx:358`).
- Phone inputs use `pattern="^[+0-9 -]{7,20}$"`, which is invalid under the browser's v-flag regex rules, so validation is skipped.

---

## P2: UX polish
- Skip the "choose staff" step when a service has one staff member.
- Hide past time slots instead of showing them crossed out.
- Ask whether customer phone should be required (no-show follow-up).
- Success page: add Apple / .ics calendar next to Google.
- Cancellation text mismatch: "free up to 24 hours" (booking form) vs "may be subject to a fee" (cancel page); not configurable per business.
- After verifying email, log the owner in or prefill the email on `/login`.
- Setup forces "Add category" before services, but categories are optional. Make the step optional or merge it into services.
- Opening hours start with every day closed; default Mon–Fri 9:00–17:00.
- New service: preselect the owner as staff when they are the only staff member.
- "Delete booking" sits next to "Cancel booking"; move delete behind a secondary menu.
- Customer emails footer says "SoloHub (private beta)". Show the salon's name and contact instead.
- Booking page `<title>` is "SoloHub" instead of the salon's name.
- Every business gets beauty-salon template copy ("luxury treatments"); signup roles are Freelancer / Consultant / Agency Owner. Depends on the target segment, decide after discovery.
- Marketing says "private beta, get in touch" and "Start 14-day free trial" on the same page. Pick one.

## What works well
- Customer booking: 4 clear steps on mobile, confirmation page with details, correct salon time in emails, working cancel link.
- Customer reschedule email shows exactly what changed.
- Owner setup guide: signup to "ready" in about 10 minutes.
- Staff portal is clean on mobile.
- Password reset email works.
- Founder story on the homepage is the strongest selling point.

## Local test data created
- Booking "Test Klant" on `lona`, 2026-12-07 17:00.
- Tenant `studio-test-almere` (approved).
- Seed Client 1 booking moved 10:00 → 11:00.
- Demo booking "Demo Tester" 2026-12-07 09:00.
- Password-reset request for the `studio-test-almere` owner.
