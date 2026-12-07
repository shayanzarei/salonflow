import type { Pool, PoolClient } from "pg";
import { normalizePhoneInput } from "@/lib/phone";

/**
 * One living client per salon. Bookings keep their own name/email/phone
 * snapshot; this helper only finds or creates the record those rows point at.
 *
 * Match order: lower(email), then normalized phone, otherwise insert.
 * A match does not overwrite the stored name or contact fields — the owner
 * edits those on the client page. Soft-deleted clients are ignored, so a
 * person can be created again after a delete.
 */
export type ClientContact = {
  name: string;
  email?: string | null;
  phone?: string | null;
};

export type SalonClient = {
  id: string;
  tenant_id: string;
  name: string;
  email: string | null;
  phone: string | null;
};

type Db = Pool | PoolClient;

const CLIENT_COLUMNS = `id, tenant_id, name, email, phone`;

export function cleanClientEmail(email: string | null | undefined): string | null {
  const trimmed = email?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

export async function findOrCreateClient(
  db: Db,
  tenantId: string,
  contact: ClientContact
): Promise<SalonClient> {
  const email = cleanClientEmail(contact.email);
  const phone = normalizePhoneInput(contact.phone);
  const name = contact.name.trim() || "Client";

  if (email) {
    const byEmail = await db.query(
      `SELECT ${CLIENT_COLUMNS}
       FROM clients
       WHERE tenant_id = $1
         AND deleted_at IS NULL
         AND email IS NOT NULL
         AND lower(email) = lower($2)
       LIMIT 1`,
      [tenantId, email]
    );
    if (byEmail.rows[0]) return byEmail.rows[0] as SalonClient;
  }

  if (phone) {
    const byPhone = await db.query(
      `SELECT ${CLIENT_COLUMNS}
       FROM clients
       WHERE tenant_id = $1
         AND deleted_at IS NULL
         AND phone = $2
       ORDER BY created_at ASC
       LIMIT 1`,
      [tenantId, phone]
    );
    if (byPhone.rows[0]) return byPhone.rows[0] as SalonClient;
  }

  // Partial unique index on lower(email). ON CONFLICT avoids aborting the
  // caller's transaction when two bookings for the same email race.
  const inserted = await db.query(
    `INSERT INTO clients (tenant_id, name, email, phone)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (tenant_id, lower(email))
       WHERE email IS NOT NULL AND deleted_at IS NULL
     DO NOTHING
     RETURNING ${CLIENT_COLUMNS}`,
    [tenantId, name, email, phone]
  );
  if (inserted.rows[0]) return inserted.rows[0] as SalonClient;

  const raced = await db.query(
    `SELECT ${CLIENT_COLUMNS}
     FROM clients
     WHERE tenant_id = $1
       AND deleted_at IS NULL
       AND email IS NOT NULL
       AND lower(email) = lower($2)
     LIMIT 1`,
    [tenantId, email]
  );
  if (!raced.rows[0]) {
    throw new Error("Client insert lost a race and the existing row was not found");
  }
  return raced.rows[0] as SalonClient;
}
