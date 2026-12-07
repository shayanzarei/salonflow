import type { Page } from "@playwright/test";
import { baseUrl, seed } from "./env";

export async function loginAsOwner(page: Page): Promise<void> {
  await page.goto(`${baseUrl()}/login`);
  await page.locator("#login-email").fill(seed.ownerEmail());
  await page.locator('input[name="password"]').fill(seed.ownerPassword());
  await page.getByRole("button", { name: /sign in|log in/i }).click();
  await page.waitForURL(/\/(dashboard|calendar|bookings)/, { timeout: 20_000 });
}

export async function loginAsStaff(page: Page): Promise<void> {
  await page.goto(`${baseUrl()}/login`);
  await page.locator("#login-email").fill(seed.staffEmail());
  await page.locator('input[name="password"]').fill(seed.staffPassword());
  await page.getByRole("button", { name: /sign in|log in/i }).click();
  await page.waitForURL(/\/staff-portal/, { timeout: 20_000 });
}
