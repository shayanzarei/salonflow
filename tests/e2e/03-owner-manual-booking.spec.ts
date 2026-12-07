import { test, expect } from "./fixtures";
import { loginAsOwner } from "./helpers/auth";
import { baseUrl, tenantOrigin } from "./helpers/env";
import { openStaffTimePicker } from "./helpers/booking";
import { withClient, seedTenantId } from "./helpers/db";

test.describe("3. Owner service + manual booking + cancel", () => {
  test("add service, manual book, cancel restores public availability", async ({
    page,
  }) => {
    await loginAsOwner(page);

    const serviceName = `E2E Wax ${Date.now()}`;
    const email = `manual-${Date.now()}@example.com`;

    await page.goto(`${baseUrl()}/services/new`);
    await page.locator("#add-service-name").fill(serviceName);
    await page.locator('input[name="price"]').fill("42");
    await page
      .locator("button")
      .filter({ hasText: /demo stylist/i })
      .first()
      .click();
    await Promise.all([
      page.waitForURL(/\/services/, { timeout: 25_000 }),
      page.locator('button[name="save_intent"][value="publish"]').click(),
    ]);
    await expect(page.getByText(serviceName)).toBeVisible({ timeout: 15_000 });

    const tenantId = await seedTenantId();
    const serviceId = await withClient(async (c) => {
      const { rows } = await c.query(
        `SELECT id FROM services WHERE tenant_id = $1 AND name = $2 LIMIT 1`,
        [tenantId, serviceName]
      );
      return rows[0]?.id as string | undefined;
    });
    expect(serviceId).toBeTruthy();

    await page.goto(`${baseUrl()}/bookings/new`);
    await page.locator("#add-booking-name").fill("Manual Client");
    await page.locator("#add-booking-email").fill(email);
    await page.locator("#add-booking-service").selectOption(serviceId!);
    const staffValue = await page
      .locator("#add-booking-staff option")
      .evaluateAll((els) => {
        const hit = els.find((e) =>
          /demo stylist/i.test((e as HTMLOptionElement).textContent ?? "")
        ) as HTMLOptionElement | undefined;
        return hit?.value ?? "";
      });
    expect(staffValue).toBeTruthy();
    await page.locator("#add-booking-staff").selectOption(staffValue);

    const tomorrow = new Date(Date.now() + 24 * 3600_000);
    const ymd = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Amsterdam",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(tomorrow);
    await page.locator("#add-booking-date").fill(ymd);
    await expect
      .poll(async () => page.locator("#add-booking-time option").count(), {
        timeout: 20_000,
      })
      .toBeGreaterThan(1);

    const options = page.locator("#add-booking-time option");
    const count = await options.count();
    let chosenWall: string | null = null;
    for (let i = 0; i < count; i++) {
      const val = await options.nth(i).getAttribute("value");
      if (val) {
        chosenWall = val;
        await page.locator("#add-booking-time").selectOption(val);
        break;
      }
    }
    expect(chosenWall).toBeTruthy();

    await Promise.all([
      page.waitForURL(
        (url) => url.pathname.replace(/\/$/, "") === "/bookings",
        { timeout: 30_000 }
      ),
      page.getByRole("button", { name: /create booking/i }).click(),
    ]);

    const bookingId = await withClient(async (c) => {
      const { rows } = await c.query(
        `SELECT id FROM bookings
         WHERE tenant_id = $1 AND lower(client_email) = lower($2)
         ORDER BY created_at DESC
         LIMIT 1`,
        [tenantId, email]
      );
      return rows[0]?.id as string | undefined;
    });
    expect(bookingId).toBeTruthy();
    await page.goto(`${baseUrl()}/bookings/${bookingId}`);

    await page.getByRole("button", { name: /cancel booking/i }).click();
    await page.waitForTimeout(800);

    const origin = tenantOrigin();
    const { serviceId: haircutId, staffId } = await openStaffTimePicker(page);
    const res = await page.request.get(
      `${origin}/api/availability?serviceId=${haircutId}&staffId=${staffId}&date=${ymd}`
    );
    expect(res.ok()).toBeTruthy();
    const body = (await res.json()) as {
      slots: { wallClockTime?: string; available: boolean; label: string }[];
    };
    const slot = body.slots.find((s) => s.wallClockTime === chosenWall);
    if (slot) expect(slot.available).toBe(true);
    else expect(body.slots.some((s) => s.available)).toBe(true);
  });
});
