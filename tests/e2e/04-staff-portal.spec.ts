import { test, expect } from "./fixtures";
import { loginAsStaff } from "./helpers/auth";
import { baseUrl } from "./helpers/env";
import { withClient, seedTenantId, getStaffIds } from "./helpers/db";

test.describe("4. Staff portal isolation", () => {
  test("staff sees only their own bookings", async ({ page }) => {
    const tenantId = await seedTenantId();
    const { stylistId, ownerStaffId } = await getStaffIds();
    expect(ownerStaffId).toBeTruthy();

    const otherEmail = `other-staff-client-${Date.now()}@example.com`;
    const mineEmail = `my-staff-client-${Date.now()}@example.com`;

    await withClient(async (c) => {
      const service = await c.query(
        `SELECT id, duration_mins FROM services
         WHERE tenant_id = $1 AND name = 'Haircut' LIMIT 1`,
        [tenantId]
      );
      const serviceId = service.rows[0].id as string;
      const duration = Number(service.rows[0].duration_mins);
      async function insertFree(opts: {
        staffId: string;
        name: string;
        email: string;
        hoursOut: number;
      }) {
        for (let attempt = 0; attempt < 12; attempt++) {
          const start = new Date(
            Date.now() +
              (opts.hoursOut + attempt * 3) * 3600_000 +
              Math.floor(Math.random() * 50) * 60_000
          );
          const end = new Date(start.getTime() + duration * 60_000);
          try {
            await c.query(
              `INSERT INTO bookings (
                 tenant_id, service_id, staff_id, client_name, client_email,
                 status, booking_start_utc, booking_end_utc, provider_iana_timezone
               ) VALUES (
                 $1,$2,$3,$4,$5,'confirmed',$6,$7,'Europe/Amsterdam'
               )`,
              [
                tenantId,
                serviceId,
                opts.staffId,
                opts.name,
                opts.email,
                start.toISOString(),
                end.toISOString(),
              ]
            );
            return;
          } catch (err) {
            const code = (err as { code?: string }).code;
            if (code !== "23P01" && code !== "40P01") throw err;
          }
        }
        throw new Error(`Could not insert booking for ${opts.name}`);
      }

      await insertFree({
        staffId: stylistId,
        name: "Mine Client",
        email: mineEmail,
        hoursOut: 20,
      });
      await insertFree({
        staffId: ownerStaffId!,
        name: "Other Client",
        email: otherEmail,
        hoursOut: 22,
      });
    });

    await loginAsStaff(page);
    await page.goto(`${baseUrl()}/staff-portal`);
    const mine = page.getByText(/mine client/i).first();
    await mine.scrollIntoViewIfNeeded();
    await expect(mine).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/other client/i)).toHaveCount(0);
  });
});
