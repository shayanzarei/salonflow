import { test, expect } from "./fixtures";
import { loginAsOwner } from "./helpers/auth";
import { nextMondayYmd, openStaffTimePicker } from "./helpers/booking";
import { baseUrl, tenantOrigin } from "./helpers/env";
import { setMondayWorking, withClient, seedTenantId } from "./helpers/db";

test.describe("7. Working hours — close Monday", () => {
  test.use({ allowHttpStatuses: [400] });

  test.afterEach(async () => {
    await setMondayWorking(true);
  });

  test("no Monday slots publicly; direct POST rejected", async ({ page }) => {
    await loginAsOwner(page);
    await page.goto(`${baseUrl()}/settings/opening-hours`);
    await expect(page.getByText(/monday/i).first()).toBeVisible();
    await setMondayWorking(false);

    const monday = nextMondayYmd();
    const { serviceId, staffId } = await openStaffTimePicker(page);

    const avail = await page.request.get(
      `${tenantOrigin()}/api/availability?serviceId=${serviceId}&staffId=${staffId}&date=${monday}`
    );
    expect(avail.ok()).toBeTruthy();
    const data = (await avail.json()) as {
      slots: { available: boolean }[];
    };
    expect(data.slots.filter((s) => s.available)).toHaveLength(0);

    const startIso = await withClient(async (c) => {
      const { rows } = await c.query(
        `SELECT (($1::date + TIME '10:00') AT TIME ZONE 'Europe/Amsterdam') AS t`,
        [monday]
      );
      return new Date(rows[0].t).toISOString();
    });

    const post = await page.request.post(`${tenantOrigin()}/api/bookings`, {
      multipart: {
        service_id: serviceId,
        staff_id: staffId,
        client_name: "Hours Probe",
        client_email: `hours-${Date.now()}@example.com`,
        client_phone: "+31612345678",
        booked_at: startIso,
      },
    });
    expect(post.status()).toBeGreaterThanOrEqual(400);
    expect(post.status()).toBeLessThan(500);

    const tenantId = await seedTenantId();
    const n = await withClient(async (c) => {
      const { rows } = await c.query(
        `SELECT COUNT(*)::int AS n FROM bookings
         WHERE tenant_id = $1 AND client_email LIKE 'hours-%'
           AND status IN ('confirmed','pending')`,
        [tenantId]
      );
      return rows[0].n as number;
    });
    expect(n).toBe(0);
  });
});
