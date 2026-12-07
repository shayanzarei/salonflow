import { expect, test } from "@playwright/test";
import { baseUrl } from "./helpers/env";
import { extractFirstHref, waitForOutboxEmail } from "./helpers/outbox";

test.describe("signup → verify email → dashboard", () => {
  test("creates account, verifies via outbox link, reaches dashboard", async ({
    page,
  }) => {
    const stamp = Date.now();
    const email = `e2e.signup.${stamp}@example.com`;
    const password = "TestPass123!";

    await page.goto(`${baseUrl()}/signup`);
    await page.locator("#first-name").fill("E2E");
    await page.locator("#last-name").fill("Signup");
    await page.locator("#email").fill(email);
    await page.locator("#password").fill(password);
    await page.locator("#company").fill(`E2E Salon ${stamp}`);
    await page.locator("#role").selectOption("freelancer");
    await page.locator('input[name="terms"]').check();
    await page.getByRole("button", { name: /create|sign up|get started|continue/i }).click();

    await page.waitForURL(/\/verify-email/, { timeout: 30_000 });

    const mail = await waitForOutboxEmail({
      toIncludes: email,
      subjectIncludes: "verif",
    });
    const verifyHref = extractFirstHref(mail.html, "/api/auth/verify-email?token=");

    await page.goto(verifyHref);
    await page.waitForURL(/\/verify-email\?verified=1/, { timeout: 20_000 });
    await page.getByRole("link", { name: /workspace|sign in|log in|dashboard/i }).click();
    await page.waitForURL(/\/login/, { timeout: 15_000 });

    await page.locator("#login-email").fill(email);
    await page.locator('input[name="password"]').fill(password);
    await page.getByRole("button", { name: /sign in|log in/i }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 20_000 });
    await expect(page).toHaveURL(/\/dashboard/);
  });
});
