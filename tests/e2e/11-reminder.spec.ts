import { test, expect } from "./fixtures";
import { insertReminderWindowBooking } from "./helpers/db";
import { clearOutbox, countOutboxEmails, waitForOutboxEmail } from "./helpers/outbox";
import { runTwentyFourHourRemindersOnce } from "./helpers/reminder";

test.describe("11. Reminder job", () => {
  test("sends one 24h reminder email and is idempotent", async () => {
    await clearOutbox();
    const email = `e2e-reminder-${Date.now()}@example.com`;
    // 24h ± 2h window → 24 hours from now sits in the middle.
    await insertReminderWindowBooking({
      clientEmail: email,
      hoursFromNow: 24,
    });

    const first = runTwentyFourHourRemindersOnce();
    expect(first.sent).toBeGreaterThanOrEqual(1);

    const mail = await waitForOutboxEmail({
      toIncludes: email,
      subjectIncludes: "remind",
      timeoutMs: 10_000,
    });
    expect(mail.html).toMatch(/\d{1,2}:\d{2}/);
    expect(mail.html).toMatch(/\b(CET|CEST)\b/);

    const before = await countOutboxEmails({
      toIncludes: email,
      subjectIncludes: "remind",
    });

    const second = runTwentyFourHourRemindersOnce();
    expect(second.sent).toBe(0);

    const after = await countOutboxEmails({
      toIncludes: email,
      subjectIncludes: "remind",
    });
    expect(after).toBe(before);
  });
});
