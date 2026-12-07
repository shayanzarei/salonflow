import { authOptions } from "@/lib/auth-options";
import type { Pool, PoolClient } from "pg";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";

export type ClientActor = {
  tenantId: string;
  staffId: string | null;
};

type Db = Pool | PoolClient;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export async function requireClientActor(): Promise<
  { actor: ClientActor } | { error: NextResponse }
> {
  const session = await getServerSession(authOptions);
  if (!session?.tenantId) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (session.isStaff) {
    if (!session.staffId) {
      return {
        error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
      };
    }
    return {
      actor: { tenantId: session.tenantId, staffId: session.staffId },
    };
  }
  return { actor: { tenantId: session.tenantId, staffId: null } };
}

/** Active client in this tenant, or null. Other tenants look the same as missing. */
export async function findActiveClient(
  db: Db,
  tenantId: string,
  clientId: string
): Promise<{ id: string } | null> {
  if (!isUuid(clientId)) return null;
  const result = await db.query(
    `SELECT id FROM clients
     WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
    [clientId, tenantId]
  );
  return result.rows[0] ?? null;
}

/**
 * Owner: any client in the tenant.
 * Staff: only a client they have a booking with.
 * Missing and out-of-scope both return false so the route can answer 404.
 */
export async function canReadClient(
  db: Db,
  actor: ClientActor,
  clientId: string
): Promise<boolean> {
  const client = await findActiveClient(db, actor.tenantId, clientId);
  if (!client) return false;
  if (!actor.staffId) return true;
  const booking = await db.query(
    `SELECT 1 FROM bookings
     WHERE tenant_id = $1 AND client_id = $2 AND staff_id = $3
     LIMIT 1`,
    [actor.tenantId, clientId, actor.staffId]
  );
  return booking.rows.length > 0;
}

export function noteBodyOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const body = value.trim();
  if (body.length < 1 || body.length > 5000) return null;
  return body;
}

/** Booking and service must belong to this tenant. A booking must also be this client's. */
export async function refsBelongToTenant(
  db: Db,
  actor: ClientActor,
  clientId: string,
  bookingId: string | null,
  serviceId: string | null
): Promise<boolean> {
  if (bookingId) {
    if (!isUuid(bookingId)) return false;
    const booking = await db.query(
      `SELECT id FROM bookings
       WHERE id = $1 AND tenant_id = $2 AND client_id = $3`,
      [bookingId, actor.tenantId, clientId]
    );
    if (!booking.rows[0]) return false;
  }
  if (serviceId) {
    if (!isUuid(serviceId)) return false;
    const service = await db.query(
      `SELECT id FROM services WHERE id = $1 AND tenant_id = $2`,
      [serviceId, actor.tenantId]
    );
    if (!service.rows[0]) return false;
  }
  return true;
}

export type NoteAccess = "ok" | "missing" | "forbidden";

export async function noteWriteAccess(
  db: Db,
  actor: ClientActor,
  noteId: string
): Promise<NoteAccess> {
  if (!isUuid(noteId)) return "missing";
  const result = await db.query(
    `SELECT author_staff_id FROM client_notes
     WHERE id = $1 AND tenant_id = $2`,
    [noteId, actor.tenantId]
  );
  const note = result.rows[0];
  if (!note) return "missing";
  if (!actor.staffId) return "ok";
  if (note.author_staff_id !== actor.staffId) return "forbidden";
  return "ok";
}
