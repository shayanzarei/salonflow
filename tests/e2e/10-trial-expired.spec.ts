import { test, expect } from "./fixtures";
import { loginAsOwner } from "./helpers/auth";
import { baseUrl, tenantOrigin } from "./helpers/env";
import { setSeedTenantTrialExpired } from "./helpers/db";

test.describe("10. Trial expired", () => {
  test.use({ allowHttpStatuses: [403, 404] });

  test("public booking blocked; owner sees billing prompt", async ({
    page,
  }) => {
    const { restore } = await setSeedTenantTrialExpired();
    try {
      const origin = tenantOrigin();
      // Public site is gated: homepage and /book show the coming-soon / blocked
      // surface (HTTP status may be 200 for the soft gate page).
      await page.goto(`${origin}/`);
      await expect(
        page.getByRole("heading", { name: /website coming soon/i })
      ).toBeVisible({ timeout: 15_000 });

      await page.goto(`${origin}/book`);
      await expect(
        page.getByRole("heading", { name: /website coming soon/i })
      ).toBeVisible({ timeout: 15_000 });

      await loginAsOwner(page);
      // Expired trial often lands on billing already; otherwise open it.
      if (!/settings\/billing/.test(page.url())) {
        await page.goto(`${baseUrl()}/settings/billing`);
      }
      await expect(
        page.getByRole("heading", { name: /your free trial has ended|choose a plan/i })
      ).toBeVisible({ timeout: 20_000 });
    } finally {
      await restore();
    }
  });
});
