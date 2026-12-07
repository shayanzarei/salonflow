import { findActiveClient, requireClientActor } from "@/lib/client-notes";
import pool from "@/lib/db";
import { NextResponse } from "next/server";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireClientActor();
  if ("error" in guard) return guard.error;
  if (guard.actor.staffId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const { id } = await context.params;
  const client = await findActiveClient(pool, guard.actor.tenantId, id);
  if (!client) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [clientRow, bookings, notes] = await Promise.all([
    pool.query(
      `SELECT id, name, email, phone, birthday::text AS birthday, client_info,
              created_at, updated_at
       FROM clients WHERE id = $1 AND tenant_id = $2`,
      [id, guard.actor.tenantId]
    ),
    pool.query(
      `SELECT id, service_id, staff_id, client_name, client_email, client_phone,
              booking_start_utc, booking_end_utc, status, created_at
       FROM bookings
       WHERE client_id = $1 AND tenant_id = $2
       ORDER BY booking_start_utc`,
      [id, guard.actor.tenantId]
    ),
    pool.query(
      `SELECT id, booking_id, service_id, author_staff_id, body, type, data,
              pinned, created_at, updated_at
       FROM client_notes
       WHERE client_id = $1 AND tenant_id = $2
       ORDER BY created_at`,
      [id, guard.actor.tenantId]
    ),
  ]);

  const payload = {
    client: clientRow.rows[0],
    bookings: bookings.rows,
    notes: notes.rows,
  };
  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="client-${id}.json"`,
    },
  });
}
