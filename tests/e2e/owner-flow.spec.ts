import { expect, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";
import { baseUrl } from "./helpers/env";

test.describe("owner dashboard", () => {
  test("login, add service, add manual booking, cancel it", async ({ page }) => {
    await loginAsOwner(page);
    await expect(page).toHaveURL(/\/(dashboard|calendar|bookings)/);

    // Add service
    await page.goto(`${baseUrl()}/services/new`);
    const serviceName = `E2E Cut ${Date.now()}`;
    await page.locator("#add-service-name").fill(serviceName);
    await page.locator('input[name="price"]').fill("42");
    const staffChip = page
      .locator('button[type="button"]')
      .filter({ hasText: /Demo Stylist/i })
      .first();
    if (await staffChip.count()) {
      await staffChip.click();
    }
    await page.getByRole("button", { name: /save service/i }).click();
    await page.waitForURL(/\/services/, { timeout: 20_000 });
    await expect(page.locator("body")).toContainText(serviceName);

    // Manual booking — Haircut + Demo Stylist (linked in seed)
    await page.goto(`${baseUrl()}/bookings/new`);
    await page.locator("#add-booking-name").fill("Manual Client");
    await page
      .locator("#add-booking-email")
      .fill(`manual-${Date.now()}@example.com`);
    await page.locator('input[type="tel"]').first().fill("+31698765432");

    await page.locator("#add-booking-service").selectOption({ label: "Haircut — €35.00 · 30min" });
    await page.locator("#add-booking-staff").selectOption({ label: "Demo Stylist — Stylist" });

    const date = new Date();
    date.setDate(date.getDate() + 3);
    if (date.getDay() === 0) date.setDate(date.getDate() + 1);
    const ymd = date.toISOString().slice(0, 10);
    await page.locator("#add-booking-date").fill(ymd);

    await page.waitForTimeout(1000);
    const timeSelect = page.locator("#add-booking-time");
    await expect(timeSelect).toBeVisible({ timeout: 15_000 });
    // Wait until real slots appear (not only the placeholder).
    await expect
      .poll(async () => timeSelect.locator("option").count(), { timeout: 15_000 })
      .toBeGreaterThan(1);
    await timeSelect.selectOption({ index: 1 });

    await page.getByRole("button", { name: /create booking/i }).click();
    await page.waitForURL(/\/bookings$/, { timeout: 20_000 });
    await expect(page.locator("body")).toContainText("Manual Client");

    const row = page.locator("tr").filter({ hasText: /Manual Client/i }).first();
    await row.locator('a[href^="/bookings/"]').click();
    await page.waitForURL(/\/bookings\/[^/?]+/, { timeout: 20_000 });
    await page.getByRole("button", { name: /cancel booking/i }).click();
    await expect(page.locator("body")).toContainText(/cancelled/i);
  });
});
