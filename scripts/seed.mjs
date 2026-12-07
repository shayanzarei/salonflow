#!/usr/bin/env node
/**
 * Seed disposable local accounts + a demo salon.
 *
 * Refuses to run unless DATABASE_URL host is localhost / 127.0.0.1.
 * Credentials come from SEED_* env vars (see .env.example) — never printed.
 *
 * Usage:
 *   npm run seed
 */
import bcrypt from "bcryptjs";
import pg from "pg";

function assertLocalDatabaseUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("DATABASE_URL is not a valid URL.");
  }
  const host = (parsed.hostname || "").toLowerCase();
  if (host !== "localhost" && host !== "127.0.0.1") {
    throw new Error(
      `Refusing to seed: DATABASE_URL host is "${host}" (must be localhost).`
    );
  }
}

function requireEnv(name) {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing required env ${name} (see .env.example).`);
  return v;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is unset.");
  assertLocalDatabaseUrl(databaseUrl);

  const ownerEmail = requireEnv("SEED_OWNER_EMAIL").toLowerCase();
  const ownerPassword = requireEnv("SEED_OWNER_PASSWORD");
  const staffEmail = requireEnv("SEED_STAFF_EMAIL").toLowerCase();
  const staffPassword = requireEnv("SEED_STAFF_PASSWORD");
  const adminEmail = requireEnv("SEED_ADMIN_EMAIL").toLowerCase();
  const adminPassword = requireEnv("SEED_ADMIN_PASSWORD");
  const tenantSlug = requireEnv("SEED_TENANT_SLUG").toLowerCase();
  const tenantName = requireEnv("SEED_TENANT_NAME");

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    await client.query("BEGIN");

    const ownerHash = await bcrypt.hash(ownerPassword, 10);
    const staffHash = await bcrypt.hash(staffPassword, 10);
    const adminHash = await bcrypt.hash(adminPassword, 10);

    await client.query(
      `INSERT INTO tenants (
         name, slug, owner_email, owner_first_name, owner_last_name, owner_role,
         plan_tier, primary_color, password_hash, website_template,
         tenant_status, website_status, is_admin, iana_timezone, slot_interval_mins,
         trial_started_at, trial_ends_at, email_verified_at
       ) VALUES (
         'Super Admin', 'super-admin-seed', $1, 'Super', 'Admin', 'Founder',
         'agency', '#111111', $2, 'signature',
         'active', 'draft', true, 'Europe/Amsterdam', 15,
         NOW(), NOW() + INTERVAL '365 days', NOW()
       )
       ON CONFLICT (slug) DO UPDATE SET
         owner_email = EXCLUDED.owner_email,
         password_hash = EXCLUDED.password_hash,
         is_admin = true,
         tenant_status = 'active'`,
      [adminEmail, adminHash]
    );

    const tenantRes = await client.query(
      `INSERT INTO tenants (
         name, slug, owner_email, owner_first_name, owner_last_name, owner_role,
         plan_tier, primary_color, password_hash, website_template,
         tenant_status, website_status, is_admin, iana_timezone, slot_interval_mins,
         tagline, about, address, phone,
         trial_started_at, trial_ends_at, email_verified_at,
         website_published_at, stripe_subscription_id
       ) VALUES (
         $1, $2, $3, 'Demo', 'Owner', 'Owner',
         'solo', '#1a1a1a', $4, 'signature',
         'active', 'published', false, 'Europe/Amsterdam', 15,
         'Book online', 'Disposable seed salon for local testing.',
         'Amsterdam', '+31600000000',
         NOW(), NOW() + INTERVAL '30 days', NOW(),
         NOW(), 'sub_seed_local'
       )
       ON CONFLICT (slug) DO UPDATE SET
         name = EXCLUDED.name,
         owner_email = EXCLUDED.owner_email,
         password_hash = EXCLUDED.password_hash,
         website_status = 'published',
         tenant_status = 'active'
       RETURNING id`,
      [tenantName, tenantSlug, ownerEmail, ownerHash]
    );
    const tenantId = tenantRes.rows[0].id;

    // Wipe disposable seed rows for this tenant so re-seed is deterministic.
    await client.query(`DELETE FROM bookings WHERE tenant_id = $1`, [tenantId]);
    await client.query(`DELETE FROM service_staff WHERE tenant_id = $1`, [tenantId]);
    await client.query(`DELETE FROM staff_working_hours WHERE tenant_id = $1`, [
      tenantId,
    ]);
    await client.query(`DELETE FROM salon_working_hours WHERE tenant_id = $1`, [
      tenantId,
    ]);
    await client.query(`DELETE FROM services WHERE tenant_id = $1`, [tenantId]);
    await client.query(`DELETE FROM staff WHERE tenant_id = $1`, [tenantId]);

    const staffRes = await client.query(
      `INSERT INTO staff (tenant_id, name, role, email, password_hash)
       VALUES ($1, 'Demo Stylist', 'Stylist', $2, $3)
       RETURNING id`,
      [tenantId, staffEmail, staffHash]
    );
    const staffId = staffRes.rows[0].id;

    await client.query(
      `INSERT INTO staff (tenant_id, name, role, email)
       VALUES ($1, 'Demo Owner', 'Owner', $2)`,
      [tenantId, ownerEmail]
    );

    const serviceRes = await client.query(
      `INSERT INTO services (
         tenant_id, name, duration_mins, buffer_after_mins, price, category, is_active, is_draft
       ) VALUES
         ($1, 'Haircut', 30, 0, 35, 'Hair', true, false),
         ($1, 'Color', 60, 0, 90, 'Hair', true, false)
       RETURNING id`,
      [tenantId]
    );
    const serviceIds = serviceRes.rows.map((r) => r.id);

    for (const serviceId of serviceIds) {
      await client.query(
        `INSERT INTO service_staff (service_id, staff_id, tenant_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (service_id, staff_id) DO NOTHING`,
        [serviceId, staffId, tenantId]
      );
    }

    for (const d of [1, 2, 3, 4, 5, 6]) {
      await client.query(
        `INSERT INTO salon_working_hours (tenant_id, day_of_week, start_time, end_time, is_working)
         VALUES ($1, $2, '09:00', '18:00', true)
         ON CONFLICT (tenant_id, day_of_week) DO UPDATE
           SET start_time = EXCLUDED.start_time,
               end_time = EXCLUDED.end_time,
               is_working = true`,
        [tenantId, d]
      );
      await client.query(
        `INSERT INTO staff_working_hours (tenant_id, staff_id, day_of_week, start_time, end_time, is_working)
         VALUES ($1, $2, $3, '09:00', '18:00', true)
         ON CONFLICT (staff_id, day_of_week) DO UPDATE
           SET start_time = EXCLUDED.start_time,
               end_time = EXCLUDED.end_time,
               is_working = true`,
        [tenantId, staffId, d]
      );
    }

    const serviceId = serviceIds[0];
    const statuses = ["confirmed", "pending", "cancelled", "completed", "no_show"];
    for (let i = 0; i < statuses.length; i++) {
      await client.query(
        `INSERT INTO bookings (
           tenant_id, service_id, staff_id, client_name, client_email, client_phone,
           status, booking_start_utc, booking_end_utc, provider_iana_timezone
         ) VALUES (
           $1, $2, $3, $4, $5, '+31600000001',
           $6,
           ((CURRENT_DATE + ($7::int) + TIME '10:00') AT TIME ZONE 'Europe/Amsterdam'),
           ((CURRENT_DATE + ($7::int) + TIME '10:30') AT TIME ZONE 'Europe/Amsterdam'),
           'Europe/Amsterdam'
         )`,
        [
          tenantId,
          serviceId,
          staffId,
          `Seed Client ${i + 1}`,
          `client${i + 1}@example.com`,
          statuses[i],
          i + 1,
        ]
      );
    }

    await client.query("COMMIT");
    console.log(
      `Seed OK: tenant slug=${tenantSlug} id=${tenantId} (credentials from SEED_* env; not printed).`
    );
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Seed failed:", err.message ?? err);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
