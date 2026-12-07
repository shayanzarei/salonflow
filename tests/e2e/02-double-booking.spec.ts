import { test, expect } from "./fixtures";
import {
  gotoConfirm,
  pickFirstAvailableSlot,
  submitConfirmForm,
} from "./helpers/booking";
import { countBookingsAtInstant } from "./helpers/db";

test.describe("2. Double booking", () => {
  test.use({ allowHttpStatuses: [409] });

  test("two contexts race the same slot; loser gets conflict redirect", async ({
    browser,
  }) => {
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    // Discover one free slot via A, then park both on the same confirm URL.
    const slot = await pickFirstAvailableSlot(pageA);
    await gotoConfirm(pageB, {
      serviceId: slot.serviceId,
      staffId: slot.staffId,
      bookedAt: slot.bookedAt,
    });

    const emailA = `e2e-race-a-${Date.now()}@example.com`;
    const emailB = `e2e-race-b-${Date.now()}@example.com`;

    await pageA.locator("#confirm-client-name").fill("Race Winner");
    await pageA.locator("#confirm-client-email").fill(emailA);
    await pageA.locator("#confirm-client-phone").fill("+31612345678");

    await pageB.locator("#confirm-client-name").fill("Race Loser");
    await pageB.locator("#confirm-client-email").fill(emailB);
    await pageB.locator("#confirm-client-phone").fill("+31612345679");

    // Submit as close to simultaneously as Playwright allows.
    await Promise.all([
      pageA.locator('button[type="submit"]').click(),
      pageB.locator('button[type="submit"]').click(),
    ]);

    // Wait until both settle.
    await Promise.race([
      pageA.waitForURL(/\/book\/success/, { timeout: 30_000 }),
      pageB.waitForURL(/\/book\/success/, { timeout: 30_000 }),
    ]);

    const aSuccess = /\/book\/success/.test(pageA.url());
    const bSuccess = /\/book\/success/.test(pageB.url());
    expect(aSuccess !== bSuccess).toBe(true);

    const loser = aSuccess ? pageB : pageA;
    const winner = aSuccess ? pageA : pageB;

    await expect(winner).toHaveURL(/\/book\/success\?booking=/);

    // Loser should land on /book/time?conflict=1 with a conflict notice.
    // If the app returns 400 (slot no longer offered) instead of 409, this
    // assertion fails and documents the UX bug.
    await expect
      .poll(() => loser.url(), { timeout: 30_000 })
      .toMatch(/\/book\/time\?.*conflict=1/);
    await expect(
      loser.getByText(/that time was just taken|pick another slot/i)
    ).toBeVisible();
    await expect(
      loser.locator("button:enabled").filter({ hasText: /^\d{1,2}:\d{2}/ })
    ).not.toHaveCount(0);

    const n = await countBookingsAtInstant({
      staffId: slot.staffId,
      startIso: slot.bookedAt,
    });
    expect(n).toBe(1);

    await contextA.close();
    await contextB.close();
  });
});
