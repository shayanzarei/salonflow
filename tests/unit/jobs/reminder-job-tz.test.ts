import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * TZ-01 contract: reminder job must not filter on legacy booked_at, must key
 * reviews off booking_end_utc, and must only set sent flags after sendEmail
 * succeeds.
 */
describe("reminder.job TZ-01", () => {
  const src = readFileSync(
    path.join(process.cwd(), "jobs/reminder.job.ts"),
    "utf8"
  );

  it("filters reminders on booking_start_utc", () => {
    expect(src).toMatch(/booking_start_utc\s+BETWEEN/);
    expect(src).not.toMatch(/b\.booked_at\s+BETWEEN/);
  });

  it("filters review requests on booking_end_utc", () => {
    expect(src).toMatch(/booking_end_utc\s+BETWEEN/);
  });

  it("sets sent flags only when sendEmail returns truthy", () => {
    expect(src).toMatch(/const sent = await sendEmail/);
    expect(src).toMatch(/if \(sent\)/);
    // Flag updates must be inside the success branch, not unconditional after await sendEmail
    expect(src).not.toMatch(
      /await sendEmail\([^)]*\);\s*await pool\.query\(\s*`UPDATE bookings SET/
    );
  });
});
