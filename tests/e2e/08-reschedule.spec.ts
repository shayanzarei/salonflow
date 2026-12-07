import { test, expect } from "./fixtures";
import { loginAsOwner } from "./helpers/auth";
import { baseUrl, tenantOrigin } from "./helpers/env";
import { withClient, seedTenantId, getStaffIds } from "./helpers/db";

function amsterdamYmd(offsetDays: number): string {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  let day = new Date(Date.now() + offsetDays * 24 * 3600_000);
  for (let i = 0; i < 10; i++) {
    const wd = new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Amsterdam",
      weekday: "short",
    }).format(day);
    if (!["Sat", "Sun", "Mon"].includes(wd)) return fmt.format(day);
    day = new Date(day.getTime() + 24 * 3600_000);
  }
  return fmt.format(day);
}

test.describe("8. Reschedule", () => {
  test("moving a booking frees the old slot and blocks the new one", async ({
    page,
  }) => {
    const tenantId = await seedTenantId();
    const { stylistId } = await getStaffIds();
    const oldYmd = amsterdamYmd(5);
    let newYmd = amsterdamYmd(12);
    if (newYmd === oldYmd) newYmd = amsterdamYmd(15);
    expect(newYmd).not.toBe(oldYmd);

    const { bookingId, serviceId } = await withClient(async (c) => {
      const service = await c.query(
        `SELECT id, duration_mins FROM services
         WHERE tenant_id = $1 AND name = 'Haircut' LIMIT 1`,
        [tenantId]
      );
      const sid = service.rows[0].id as string;
      const duration = Number(service.rows[0].duration_mins);

      const inserted = await c.query(
        `INSERT INTO bookings (
           tenant_id, service_id, staff_id, client_name, client_email,
           status, booking_start_utc, booking_end_utc, provider_iana_timezone
         ) VALUES (
           $1, $2, $3, 'Reschedule Client', $4, 'confirmed',
           ($5::date + TIME '16:30') AT TIME ZONE 'Europe/Amsterdam',
           (($5::date + TIME '16:30') AT TIME ZONE 'Europe/Amsterdam')
             + make_interval(mins => $6::int),
           'Europe/Amsterdam'
         ) RETURNING id`,
        [
          tenantId,
          sid,
          stylistId,
          `reschedule-${Date.now()}@example.com`,
          oldYmd,
          duration,
        ]
      );
      return { bookingId: inserted.rows[0].id as string, serviceId: sid };
    });

    await loginAsOwner(page);
    await page.goto(`${baseUrl()}/bookings/${bookingId}`);

    // Change the date so EditBookingForm reloads open slots (not only "current").
    await page.locator("#booking-edit-date").fill(newYmd);

    await expect
      .poll(
        async () =>
          page.locator("#booking-edit-time option").evaluateAll((els) =>
            els
              .map((e) => (e as HTMLOptionElement).value)
              .filter((v) => Boolean(v))
          ),
        { timeout: 25_000 }
      )
      .not.toEqual([]);

    const values = await page
      .locator("#booking-edit-time option")
      .evaluateAll((els) =>
        els
          .map((e) => (e as HTMLOptionElement).value)
          .filter((v) => Boolean(v))
      );

    const picked =
      values.find((v) => v === "14:00") ??
      values.find((v) => v && v !== "16:30") ??
      null;
    expect(picked, `available times: ${values.join(",")}`).toBeTruthy();
    expect(picked).not.toBe("16:30");

    await page.locator("#booking-edit-time").selectOption(picked!);
    await page.getByRole("button", { name: /save changes/i }).click();
    await page.waitForTimeout(1500);

    const wall = await withClient(async (c) => {
      const { rows } = await c.query(
        `SELECT
           to_char(booking_start_utc AT TIME ZONE 'Europe/Amsterdam', 'YYYY-MM-DD') AS ymd,
           to_char(booking_start_utc AT TIME ZONE 'Europe/Amsterdam', 'HH24:MI') AS wall
         FROM bookings WHERE id = $1`,
        [bookingId]
      );
      return rows[0] as { ymd: string; wall: string };
    });
    expect(wall.ymd).toBe(newYmd);
    expect(wall.wall).toBe(picked);

    const origin = tenantOrigin();
    const [oldAvail, newAvail] = await Promise.all([
      page.request.get(
        `${origin}/api/availability?serviceId=${serviceId}&staffId=${stylistId}&date=${oldYmd}`
      ),
      page.request.get(
        `${origin}/api/availability?serviceId=${serviceId}&staffId=${stylistId}&date=${newYmd}`
      ),
    ]);
    expect(oldAvail.ok()).toBeTruthy();
    expect(newAvail.ok()).toBeTruthy();
    const oldBody = (await oldAvail.json()) as {
      slots: { wallClockTime: string; available: boolean }[];
    };
    const newBody = (await newAvail.json()) as {
      slots: { wallClockTime: string; available: boolean }[];
    };
    const oldSlot = oldBody.slots.find((s) => s.wallClockTime === "16:30");
    expect(oldSlot?.available).toBe(true);

    const newPicked = newBody.slots.find((s) => s.wallClockTime === picked);
    expect(newPicked?.available).toBe(false);
  });
});
