import { test, expect } from "./fixtures";
import { pickFirstAvailableSlot, submitConfirmForm } from "./helpers/booking";
import { loginAsOwner } from "./helpers/auth";
import { baseUrl, SALON_ZONE } from "./helpers/env";
import { clearOutbox, waitForOutboxEmail } from "./helpers/outbox";

test.describe("6. Timezone (browser America/New_York)", () => {
  test.use({ timezoneId: "America/New_York" });

  test("UI + email + owner calendar show salon Europe/Amsterdam time", async ({
    page,
  }) => {
    await clearOutbox();
    const email = `e2e-tz-${Date.now()}@example.com`;
    const { bookedAt, slotLabel } = await pickFirstAvailableSlot(page);

    const start = new Date(bookedAt);
    const salonTime24 = start.toLocaleTimeString("en-GB", {
      timeZone: SALON_ZONE,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    // Slot picker must show salon wall clock, not America/New_York.
    const nyTime = start.toLocaleTimeString("en-GB", {
      timeZone: "America/New_York",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    expect(slotLabel.replace(/\s*(AM|PM)/i, "").trim()).toMatch(
      new RegExp(
        `${Number(salonTime24.slice(0, 2)) % 12 || 12}:${salonTime24.slice(3)}|${salonTime24}|${Number(salonTime24.slice(0, 2))}:${salonTime24.slice(3)}`
      )
    );
    // If NY offset differs, the picker label must NOT equal NY wall time alone
    // when that would disagree with salon time.
    if (salonTime24 !== nyTime) {
      expect(slotLabel).not.toMatch(
        new RegExp(`^${nyTime}\\s*(AM|PM)?$`, "i")
      );
    }

    await submitConfirmForm(page, {
      name: "TZ Client",
      email,
      phone: "+31612345678",
    });
    await page.waitForURL(/\/book\/success/, { timeout: 30_000 });
    const hour = Number(salonTime24.slice(0, 2));
    const minute = salonTime24.slice(3);
    const hour12 = hour % 12 === 0 ? 12 : hour % 12;
    await expect(page.locator("body")).toContainText(
      new RegExp(`${hour12}:${minute}|${salonTime24}`)
    );

    const mail = await waitForOutboxEmail({
      toIncludes: email,
      subjectIncludes: "Booking confirmed",
    });
    expect(mail.html).toMatch(/\b(CET|CEST)\b/);
    expect(mail.html).toMatch(
      new RegExp(`${hour12}:${minute}|${salonTime24}`)
    );

    await loginAsOwner(page);
    await page.goto(`${baseUrl()}/calendar`);
    await expect(page.locator("body")).toContainText(
      new RegExp(`${hour12}:${minute}|${salonTime24}|TZ Client`)
    );
  });
});
