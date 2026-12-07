import pg from "pg";
import { e2eDatabaseUrl, requireEnv, seed } from "./env";

function databaseUrl(): string {
  return e2eDatabaseUrl();
}

export async function withClient<T>(
  fn: (client: pg.Client) => Promise<T>
): Promise<T> {
  const client = new pg.Client({ connectionString: databaseUrl() });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

export async function seedTenantId(): Promise<string> {
  return withClient(async (c) => {
    const { rows } = await c.query(
      `SELECT id FROM tenants WHERE slug = $1`,
      [seed.tenantSlug()]
    );
    if (!rows[0]) throw new Error("Seed tenant missing — run seed");
    return rows[0].id as string;
  });
}

export async function countBookingsForClientEmail(email: string): Promise<number> {
  const tenantId = await seedTenantId();
  return withClient(async (c) => {
    const { rows } = await c.query(
      `SELECT COUNT(*)::int AS n FROM bookings
       WHERE tenant_id = $1 AND lower(client_email) = lower($2)
         AND status IN ('confirmed','pending')`,
      [tenantId, email]
    );
    return rows[0].n as number;
  });
}

export async function countBookingsAtInstant(opts: {
  staffId: string;
  startIso: string;
}): Promise<number> {
  const tenantId = await seedTenantId();
  return withClient(async (c) => {
    const { rows } = await c.query(
      `SELECT COUNT(*)::int AS n FROM bookings
       WHERE tenant_id = $1 AND staff_id = $2
         AND booking_start_utc = $3::timestamptz
         AND status IN ('confirmed','pending')`,
      [tenantId, opts.staffId, opts.startIso]
    );
    return rows[0].n as number;
  });
}

export async function setSeedTenantTrialExpired(): Promise<{
  restore: () => Promise<void>;
}> {
  const slug = seed.tenantSlug();
  const snapshot = await withClient(async (c) => {
    const { rows } = await c.query(
      `SELECT tenant_status, trial_ends_at, stripe_subscription_id, website_status
       FROM tenants WHERE slug = $1`,
      [slug]
    );
    return rows[0] as {
      tenant_status: string;
      trial_ends_at: string | null;
      stripe_subscription_id: string | null;
      website_status: string;
    };
  });

  await withClient(async (c) => {
    await c.query(
      `UPDATE tenants
       SET tenant_status = 'trial',
           trial_ends_at = NOW() - INTERVAL '1 day',
           stripe_subscription_id = NULL,
           website_status = 'published'
       WHERE slug = $1`,
      [slug]
    );
  });

  return {
    restore: async () => {
      await withClient(async (c) => {
        await c.query(
          `UPDATE tenants
           SET tenant_status = $2,
               trial_ends_at = $3,
               stripe_subscription_id = $4,
               website_status = $5
           WHERE slug = $1`,
          [
            slug,
            snapshot.tenant_status,
            snapshot.trial_ends_at,
            snapshot.stripe_subscription_id,
            snapshot.website_status,
          ]
        );
      });
    },
  };
}

export async function setMondayWorking(isWorking: boolean): Promise<void> {
  const tenantId = await seedTenantId();
  await withClient(async (c) => {
    await c.query(
      `UPDATE salon_working_hours
       SET is_working = $2
       WHERE tenant_id = $1 AND day_of_week = 1`,
      [tenantId, isWorking]
    );
    await c.query(
      `UPDATE staff_working_hours
       SET is_working = $2
       WHERE tenant_id = $1 AND day_of_week = 1`,
      [tenantId, isWorking]
    );
  });
}

export async function insertReminderWindowBooking(opts: {
  clientEmail: string;
  hoursFromNow: number;
}): Promise<{ id: string; staffId: string; serviceId: string }> {
  const tenantId = await seedTenantId();
  return withClient(async (c) => {
    const staff = await c.query(
      `SELECT id FROM staff WHERE tenant_id = $1 AND email = $2 LIMIT 1`,
      [tenantId, requireEnv("SEED_STAFF_EMAIL").toLowerCase()]
    );
    const service = await c.query(
      `SELECT id, duration_mins FROM services
       WHERE tenant_id = $1 AND name = 'Haircut' LIMIT 1`,
      [tenantId]
    );
    const staffId = staff.rows[0].id as string;
    const serviceId = service.rows[0].id as string;
    const duration = Number(service.rows[0].duration_mins);
    // Land inside the 24h±2h window. Retry with fresh jitter if another
    // project/spec already occupies that instant (same e2e DB, no reseed).
    for (let attempt = 0; attempt < 12; attempt++) {
      const jitterMins = 5 + attempt * 7 + Math.floor(Math.random() * 5);
      const start = new Date(
        Date.now() + opts.hoursFromNow * 3600_000 + jitterMins * 60_000
      );
      const end = new Date(start.getTime() + duration * 60_000);
      try {
        const { rows } = await c.query(
          `INSERT INTO bookings (
             tenant_id, service_id, staff_id, client_name, client_email, client_phone,
             status, booking_start_utc, booking_end_utc, provider_iana_timezone,
             reminder_48h_sent, reminder_24h_sent, reminder_2h_sent
           ) VALUES (
             $1,$2,$3,'Reminder Client',$4,'+31600000099','confirmed',$5,$6,
             'Europe/Amsterdam', false, false, false
           ) RETURNING id`,
          [
            tenantId,
            serviceId,
            staffId,
            opts.clientEmail,
            start.toISOString(),
            end.toISOString(),
          ]
        );
        return { id: rows[0].id as string, staffId, serviceId };
      } catch (err) {
        const code = (err as { code?: string }).code;
        if (code !== "23P01" && code !== "40P01") throw err;
      }
    }
    throw new Error("Could not insert reminder booking without overlap");
  });
}

export async function getStaffIds(): Promise<{ stylistId: string; ownerStaffId: string | null }> {
  const tenantId = await seedTenantId();
  return withClient(async (c) => {
    const stylist = await c.query(
      `SELECT id FROM staff WHERE tenant_id = $1 AND email = $2`,
      [tenantId, requireEnv("SEED_STAFF_EMAIL").toLowerCase()]
    );
    const owner = await c.query(
      `SELECT id FROM staff WHERE tenant_id = $1 AND name = 'Demo Owner' LIMIT 1`,
      [tenantId]
    );
    return {
      stylistId: stylist.rows[0].id as string,
      ownerStaffId: (owner.rows[0]?.id as string) ?? null,
    };
  });
}
