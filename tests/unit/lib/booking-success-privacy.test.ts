import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * UX-01 privacy contract for /book/success:
 * - Lookup must be scoped to the Host tenant (no cross-salon UUID oracle).
 * - Client PII columns must never be selected for the unauthenticated page.
 */
describe("book/success privacy", () => {
  const src = readFileSync(
    path.join(
      process.cwd(),
      "app/(booking)/book/success/page.tsx"
    ),
    "utf8"
  );

  it("scopes the booking lookup to tenant_id", () => {
    expect(src).toMatch(/WHERE\s+b\.id\s*=\s*\$1\s+AND\s+b\.tenant_id\s*=\s*\$2/);
  });

  it("does not select client PII columns", () => {
    const selectMatch = src.match(/SELECT[\s\S]*?FROM bookings b/);
    expect(selectMatch?.[0] ?? "").not.toMatch(
      /\bclient_name\b|\bclient_email\b|\bclient_phone\b/
    );
  });
});

describe("BookingConfirmForm success redirect", () => {
  const src = readFileSync(
    path.join(process.cwd(), "components/booking/BookingConfirmForm.tsx"),
    "utf8"
  );

  it("requests JSON and navigates with booking id", () => {
    expect(src).toContain('Accept: "application/json"');
    expect(src).toContain("/book/success?booking=");
    expect(src).toContain("body.id");
  });

  it("UX-03: 409 redirects to /book/time with conflict=1", () => {
    expect(src).toContain("res.status === 409");
    expect(src).toContain('/book/time?');
    expect(src).toContain('conflict');
  });
});

describe("TZ-06 Google Calendar end time", () => {
  const src = readFileSync(
    path.join(process.cwd(), "app/(booking)/book/success/page.tsx"),
    "utf8"
  );

  it("uses booking_end_utc for the calendar dates range", () => {
    expect(src).toContain("booking_end_utc");
    expect(src).toContain("googleCalendarDates");
    expect(src).toContain("bookedEnd");
  });
});
