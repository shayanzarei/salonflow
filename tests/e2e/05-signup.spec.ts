import { test, expect } from "./fixtures";
import { baseUrl } from "./helpers/env";
import {
  clearOutbox,
  extractFirstHref,
  waitForOutboxEmail,
} from "./helpers/outbox";

test.describe("5. Signup + verify + login", () => {
  test("new account verifies via outbox and reaches dashboard", async ({
    page,
  }) => {
    await clearOutbox();
    const email = `e2e-signup-${Date.now()}@example.com`;
    const password = `TestPass!${Date.now().toString().slice(-4)}`;

    await page.goto(`${baseUrl()}/signup`);
    await page.locator("#first-name").fill("E2E");
    await page.locator("#last-name").fill("Signup");
    await page.locator("#email").fill(email);
    await page.locator("#password").fill(password);
    await page.locator("#company").fill(`E2E Salon ${Date.now()}`);
    await page.locator("#role").selectOption("freelancer");
    await page.locator('input[name="terms"]').check();
    await page.getByRole("button", { name: /create|sign up|start/i }).click();
    await page.waitForURL(/\/verify-email/, { timeout: 30_000 });

    const mail = await waitForOutboxEmail({
      toIncludes: email,
      subjectIncludes: "verif",
      timeoutMs: 30_000,
    });
    const verifyHref = extractFirstHref(mail.html, "verify-email");
    // Always open via localhost — emails may embed NEXT_PUBLIC_APP_URL.
    const parsed = new URL(verifyHref, baseUrl());
    const localVerify = `${baseUrl()}${parsed.pathname}${parsed.search}`;
    await page.goto(localVerify);
    await page.waitForURL(/\/verify-email\?verified=1/, { timeout: 20_000 });

    await page.goto(`${baseUrl()}/login`);
    await page.locator("#login-email").fill(email);
    await page.locator('input[name="password"]').fill(password);
    await page.getByRole("button", { name: /sign in/i }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
    await expect(page.locator("body")).toContainText(/dashboard|bookings|today/i);
  });
});
