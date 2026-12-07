import type { Page } from "@playwright/test";
import { tenantOrigin } from "./env";

async function clickFirstAvailableSlot(page: Page): Promise<boolean> {
  // Wait for availability fetch to settle.
  await page
    .getByText(/loading availability|beschikbaarheid/i)
    .waitFor({ state: "hidden", timeout: 10_000 })
    .catch(() => undefined);
  await page.waitForTimeout(400);
  const enabled = page
    .locator("button:enabled")
    .filter({ hasText: /^\d{1,2}:\d{2}\s*(AM|PM)?$/i });
  if ((await enabled.count()) === 0) return false;
  await enabled.first().click();
  return true;
}

/** Walk public booking through service → staff → first available slot → confirm URL. */
export async function pickFirstAvailableSlot(page: Page): Promise<{
  serviceId: string;
  staffId: string;
  bookedAt: string;
}> {
  const origin = tenantOrigin();
  await page.goto(`${origin}/book`);
  await page.locator('a[href^="/book/staff?service="]').first().waitFor();

  // Prefer Haircut (shorter) when present.
  const haircut = page.locator('a[href^="/book/staff?service="]').filter({
    hasText: /haircut/i,
  });
  if ((await haircut.count()) > 0) {
    await haircut.first().click();
  } else {
    await page.locator('a[href^="/book/staff?service="]').first().click();
  }
  await page.waitForURL(/\/book\/staff\?service=/);

  const staffLink = page
    .locator('a[href*="/book/time?"]')
    .filter({ hasText: /demo stylist/i })
    .first();
  const fallbackStaff = page.locator('a[href*="/book/time?"]').first();
  const link = (await staffLink.count()) > 0 ? staffLink : fallbackStaff;
  const href = await link.getAttribute("href");
  if (!href) throw new Error("No staff link found");
  const staffUrl = new URL(href, origin);
  const serviceId = staffUrl.searchParams.get("service") ?? "";
  const staffId = staffUrl.searchParams.get("staff") ?? "";
  await link.click();
  await page.waitForURL(/\/book\/time\?/);

  let picked = await clickFirstAvailableSlot(page);
  if (!picked) {
    // Advance a few days in the calendar (day number buttons).
    const dayButtons = page.locator("button").filter({ hasText: /^\d{1,2}$/ });
    const dayCount = await dayButtons.count();
    for (let i = 0; i < Math.min(dayCount, 12) && !picked; i++) {
      await dayButtons.nth(i).click();
      picked = await clickFirstAvailableSlot(page);
    }
  }
  if (!picked) {
    await page.getByRole("button", { name: "›" }).click();
    const dayButtons = page.locator("button").filter({ hasText: /^\d{1,2}$/ });
    const dayCount = await dayButtons.count();
    for (let i = 0; i < Math.min(dayCount, 10) && !picked; i++) {
      await dayButtons.nth(i).click();
      picked = await clickFirstAvailableSlot(page);
    }
  }
  if (!picked) {
    throw new Error("No available time slots found");
  }

  await page
    .getByRole("button", { name: /continue to confirmation|verder naar bevestiging/i })
    .click();
  await page.waitForURL(/\/book\/confirm\?/, { timeout: 20_000 });
  const confirmUrl = new URL(page.url());
  const bookedAt = confirmUrl.searchParams.get("time") ?? "";
  if (!bookedAt) throw new Error("Missing time param on confirm URL");

  return { serviceId, staffId, bookedAt };
}

export async function submitConfirmForm(
  page: Page,
  client: { name: string; email: string; phone?: string }
): Promise<void> {
  await page.locator("#confirm-client-name").fill(client.name);
  await page.locator("#confirm-client-email").fill(client.email);
  if (client.phone) {
    await page.locator("#confirm-client-phone").fill(client.phone);
  }
  await page.locator('button[type="submit"]').click();
}
