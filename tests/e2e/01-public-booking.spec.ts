import { test, expect } from "./fixtures";
import { pickFirstAvailableSlot, submitConfirmForm } from "./helpers/booking";
import { seed, SALON_ZONE } from "./helpers/env";
import { clearOutbox, waitForOutboxEmail } from "./helpers/outbox";

test.describe("1. Public booking", () => {
  test("service → staff → time → confirm → success + outbox email", async ({
    page,
  }) => {
    await clearOutbox();
    const email = `e2e-book-${Date.now()}@example.com`;
    const { bookedAt, dateYmd } = await pickFirstAvailableSlot(page);

    await submitConfirmForm(page, {
      name: "E2E Booker",
      email,
      phone: "+31612345678",
    });
    await page.waitForURL(/\/book\/success\?booking=/, { timeout: 30_000 });

    await expect(page.getByText(/haircut/i).first()).toBeVisible();
    await expect(page.getByText(/demo stylist/i).first()).toBeVisible();

    const start = new Date(bookedAt);
    const salonTime = start.toLocaleTimeString("en-GB", {
      timeZone: SALON_ZONE,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const hour = Number(salonTime.slice(0, 2));
    const minute = salonTime.slice(3);
    const hour12 = hour % 12 === 0 ? 12 : hour % 12;
    await expect(page.locator("body")).toContainText(
      new RegExp(`${hour12}:${minute}|${salonTime}`)
    );

    const mail = await waitForOutboxEmail({
      toIncludes: email,
      subjectIncludes: "Booking confirmed",
    });
    expect(mail.html).toMatch(/\d{1,2}:\d{2}/);
    expect(mail.html).toMatch(/\b(CET|CEST)\b/);
    // Date appears in NL or EN form — at least the day-of-month from salon zone.
    const day = Number(dateYmd.slice(-2));
    expect(mail.html).toMatch(new RegExp(String(day)));
    expect(mail.html.toLowerCase()).toContain(seed.tenantName().toLowerCase());
  });
});
