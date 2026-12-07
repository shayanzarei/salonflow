import type { Page } from "@playwright/test";
import { baseUrl, seed } from "./env";

async function login(page: Page, email: string, password: string): Promise<void> {
  await page.goto(`${baseUrl()}/login`);
  await page.locator("#login-email").fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
}

export async function loginAsOwner(page: Page): Promise<void> {
  await login(page, seed.ownerEmail(), seed.ownerPassword());
  // Expired trial may bounce owners straight to billing.
  await page.waitForURL(
    /\/(dashboard|calendar|bookings|settings\/billing)/,
    { timeout: 25_000 }
  );
}

export async function loginAsStaff(page: Page): Promise<void> {
  await login(page, seed.staffEmail(), seed.staffPassword());
  await page.waitForURL(/\/staff-portal/, { timeout: 25_000 });
}

export async function loginAsAdmin(page: Page): Promise<void> {
  await login(page, seed.adminEmail(), seed.adminPassword());
  await page.waitForURL(/\/admin/, { timeout: 25_000 });
}
