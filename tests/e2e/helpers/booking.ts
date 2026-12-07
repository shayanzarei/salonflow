import type { Page } from "@playwright/test";
import { tenantOrigin } from "./env";

async function clickFirstAvailableSlot(page: Page): Promise<string | null> {
  await page
    .getByText(/loading availability|beschikbaarheid/i)
    .waitFor({ state: "hidden", timeout: 12_000 })
    .catch(() => undefined);
  await page.waitForTimeout(400);
  const enabled = page
    .locator("button:enabled")
    .filter({ hasText: /^\d{1,2}:\d{2}\s*(AM|PM)?$/i });
  if ((await enabled.count()) === 0) return null;
  const label = (await enabled.first().innerText()).trim();
  await enabled.first().click();
  return label;
}

export async function openStaffTimePicker(
  page: Page,
  opts?: { preferStaffName?: RegExp }
): Promise<{ serviceId: string; staffId: string }> {
  const origin = tenantOrigin();
  await page.goto(`${origin}/book`);
  await page.locator('a[href^="/book/staff?service="]').first().waitFor();

  const haircut = page
    .locator('a[href^="/book/staff?service="]')
    .filter({ hasText: /haircut/i });
  if ((await haircut.count()) > 0) await haircut.first().click();
  else await page.locator('a[href^="/book/staff?service="]').first().click();
  await page.waitForURL(/\/book\/staff\?service=/);

  const prefer = opts?.preferStaffName ?? /demo stylist/i;
  const stylist = page.locator('a[href*="/book/time?"]').filter({ hasText: prefer });
  const link =
    (await stylist.count()) > 0
      ? stylist.first()
      : page.locator('a[href*="/book/time?"]').first();
  const href = await link.getAttribute("href");
  if (!href) throw new Error("No staff link");
  const u = new URL(href, origin);
  const serviceId = u.searchParams.get("service") ?? "";
  const staffId = u.searchParams.get("staff") ?? "";
  await link.click();
  await page.waitForURL(/\/book\/time\?/);
  return { serviceId, staffId };
}

export async function pickFirstAvailableSlot(page: Page): Promise<{
  serviceId: string;
  staffId: string;
  bookedAt: string;
  slotLabel: string;
  dateYmd: string;
}> {
  const { serviceId, staffId } = await openStaffTimePicker(page);

  let slotLabel = await clickFirstAvailableSlot(page);
  if (!slotLabel) {
    const days = page.locator("button").filter({ hasText: /^\d{1,2}$/ });
    const n = await days.count();
    for (let i = 0; i < Math.min(n, 14) && !slotLabel; i++) {
      await days.nth(i).click();
      slotLabel = await clickFirstAvailableSlot(page);
    }
  }
  if (!slotLabel) throw new Error("No available slots");

  await page
    .getByRole("button", {
      name: /continue to confirmation|verder naar bevestiging/i,
    })
    .click();
  await page.waitForURL(/\/book\/confirm\?/, { timeout: 20_000 });
  const url = new URL(page.url());
  const bookedAt = url.searchParams.get("time") ?? "";
  if (!bookedAt) throw new Error("Missing time on confirm URL");
  // Derive salon-local date from the UTC instant for assertions.
  const dateYmd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(bookedAt));
  return { serviceId, staffId, bookedAt, slotLabel, dateYmd };
}

export async function gotoConfirm(
  page: Page,
  opts: { serviceId: string; staffId: string; bookedAt: string }
): Promise<void> {
  const origin = tenantOrigin();
  const params = new URLSearchParams({
    service: opts.serviceId,
    staff: opts.staffId,
    time: opts.bookedAt,
  });
  await page.goto(`${origin}/book/confirm?${params.toString()}`);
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

/** Next Monday as YYYY-MM-DD in Europe/Amsterdam. */
export function nextMondayYmd(): string {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  let ymd = fmt.format(new Date());
  for (let i = 0; i < 14; i++) {
    const [y, m, d] = ymd.split("-").map(Number);
    const noonUtc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    const weekday = new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Amsterdam",
      weekday: "short",
    }).format(noonUtc);
    if (weekday === "Mon" && i > 0) return ymd;
    // step one calendar day in salon zone by adding 24h from noon
    const next = new Date(noonUtc.getTime() + 24 * 3600_000);
    ymd = fmt.format(next);
  }
  throw new Error("Could not find next Monday");
}
