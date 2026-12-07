import { expect, test } from "@playwright/test";
import { pickFirstAvailableSlot, submitConfirmForm } from "./helpers/booking";
import { tenantOrigin } from "./helpers/env";

test.describe("double booking", () => {
  test("second session gets conflict redirect to /book/time", async ({
    browser,
  }) => {
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    const slot = await pickFirstAvailableSlot(pageA);
    // Mirror the same confirm URL in session B before A submits.
    const confirmPath = `/book/confirm?service=${slot.serviceId}&staff=${slot.staffId}&time=${encodeURIComponent(slot.bookedAt)}`;
    await pageB.goto(`${tenantOrigin()}${confirmPath}`);

    await submitConfirmForm(pageA, {
      name: "First Winner",
      email: `first-${Date.now()}@example.com`,
      phone: "+31611111111",
    });
    await pageA.waitForURL(/\/book\/success\?booking=/, { timeout: 30_000 });

    await submitConfirmForm(pageB, {
      name: "Second Loser",
      email: `second-${Date.now()}@example.com`,
      phone: "+31622222222",
    });

    await pageB.waitForURL(/\/book\/time\?/, { timeout: 30_000 });
    expect(pageB.url()).toContain("conflict=1");
    await expect(
      pageB.locator('[role="alert"]').filter({ hasText: /taken|another slot/i })
    ).toBeVisible();
    await expect(pageB.locator("body")).toContainText(/available times|select a date/i);

    await contextA.close();
    await contextB.close();
  });
});
