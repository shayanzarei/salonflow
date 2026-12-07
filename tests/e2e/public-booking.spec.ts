import { expect, test } from "@playwright/test";
import { pickFirstAvailableSlot, submitConfirmForm } from "./helpers/booking";
import { seed, tenantOrigin } from "./helpers/env";
import { waitForOutboxEmail } from "./helpers/outbox";

test.describe("public booking", () => {
  test("service → staff → time → confirm → success + outbox email", async ({
    page,
  }) => {
    const email = `e2e-booker-${Date.now()}@example.com`;
    await pickFirstAvailableSlot(page);

    await expect(page.getByRole("heading").first()).toBeVisible();
    await submitConfirmForm(page, {
      name: "E2E Booker",
      email,
      phone: "+31612345678",
    });

    await page.waitForURL(/\/book\/success\?booking=/, { timeout: 30_000 });
    await expect(page).toHaveURL(/booking=/);
    await expect(page.locator("body")).toContainText(/E2E Booker|confirmed|booked/i);

    const mail = await waitForOutboxEmail({
      toIncludes: email,
      subjectIncludes: "confirm",
    });
    expect(mail.subject.toLowerCase()).toMatch(/confirm|booking/);
    expect(mail.html).toContain(seed.tenantName());
  });

  test("tenant home loads for seeded slug", async ({ page }) => {
    await page.goto(tenantOrigin());
    await expect(page.locator("body")).toContainText(new RegExp(seed.tenantName(), "i"));
  });
});
