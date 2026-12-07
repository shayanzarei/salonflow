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

### BW-02: During private beta, a trial ending locks a business out with no way to pay
- `BETA_MODE=true` blocks Stripe checkout (503), and the billing page says "Paid plans aren't open yet. Keep using everything for free".
- Trial expiry still removes access to the dashboard and public site after 14 days. A test business's booking site would go offline with nothing they can do.
- Fix (decision needed, default proposed): while `BETA_MODE` is on, tenants approved by the admin keep access after the trial ends. The admin sees them flagged as "beta access". The trial-ending emails don't threaten lockout.

### BW-03: Billing page shows contradictory states at once
- Approved trial owner: "You're on the private beta, free" + "Your free trial has ended" + "14 days left in your free trial", all on one screen.
- Seeded owner: "SOLO PLAN · TRIAL" + "Subscription active — manage renewals" + "25 days left (full Hub access)" + "private beta free". Clicking another plan does nothing visible.
- Fix: one status block derived from one source (beta / trial with N days / paid / expired), and plan buttons that either work or are disabled with a reason.

### BW-04: Claims the product or company cannot back up
| Claim | Where |
|---|---|
| "SOC 2 TYPE II", "GDPR COMPLIANT" badges | `/signup` |
| "2FA-ready" / "2FA-GEREED" (no 2FA in code), "256-bit SSL" badge | `/login` |
| "Our support team helps you 24/7" | `/login` |
| "Average response time: under 4 hours" | `/contact` |
| "Automated invoicing / get paid faster" (no invoicing feature) | homepage hero, `/verify-email` "What's waiting for you" |
| "Billing & Invoicing" demo focus option | `/book-demo` |
| "stunning .nl website" (businesses get `name.solohub.nl`) | homepage |
| "Custom domain", "SLA guarantee", "Dedicated account manager" rows | `/pricing` comparison table |

Fix: remove or rewrite in en and nl (`lib/i18n/catalog/*`). Replace invoicing with features that exist: reminders (48h/24h/2h), review requests, staff portal.

### BW-05: Dead links
- `/terms` returns 404, but it is linked from the footer and the signup terms checkbox.
- `/blog` returns 404, linked from the footer.
- Dashboard "Help & Support" links to `/`, which redirects a logged-in owner back into the app, so it leads nowhere.

### BW-06: Demo booking shows fake data and accepts past times
- `/book-demo/confirmation` shows a hardcoded "Monday, October 16, 2023, 11:30 AM" instead of the booked slot.
- The page says "Google Meet link provided in email"; the stored link is Jitsi (`meet.jit.si`). The email is correct (shows the real date).
- Slots earlier today are offered and accepted. Booked 09:00 at 15:38 the same day.

### BW-07: Public salon site shows setup leftovers to customers
- "Add a hero image in settings" is rendered in the public hero when no image is set.
- "0+ happy clients", "0.0 average rating", "1+ years experience" for a new business.
- Fix: neutral fallback hero with no instruction text; hide zero/empty stats and empty sections.

### BW-08: Approval flow gives nobody the information they need
- The owner gets no email when the site is submitted, approved or sent back to draft. Only the admin gets a WhatsApp on submit.
- Admin can't preview a pending site ("Open live site" shows "coming soon").
- No note field when moving back to draft, though the API accepts `website_review_note`.
- Admin overview shows total salons, total bookings and "platform revenue" (the salons' booking revenue, not SoloHub's). It doesn't show pending approvals, trials ending, or SoloHub's own MRR.
- Tenant list lacks trial end, paid/beta state and time waiting. Typo "Signuture" in the template filter.

---

## P1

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
