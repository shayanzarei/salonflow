import { canReadClient, noteBodyOrNull, refsBelongToTenant, requireClientActor } from "@/lib/client-notes";
import pool from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const guard = await requireClientActor();
  if ("error" in guard) return guard.error;
  const { actor } = guard;
  const clientId = req.nextUrl.searchParams.get("clientId") ?? "";
  if (!(await canReadClient(pool, actor, clientId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const result = await pool.query(
    `SELECT n.id, n.body, n.created_at, n.updated_at, n.pinned, n.author_staff_id,
            n.booking_id, n.service_id,
            st.name AS author_name,
            s.name AS service_name,
            b.booking_start_utc
     FROM client_notes n
     LEFT JOIN staff st ON st.id = n.author_staff_id AND st.tenant_id = n.tenant_id
     LEFT JOIN services s ON s.id = n.service_id AND s.tenant_id = n.tenant_id
     LEFT JOIN bookings b ON b.id = n.booking_id AND b.tenant_id = n.tenant_id
     WHERE n.tenant_id = $1 AND n.client_id = $2
     ORDER BY n.pinned DESC, n.created_at DESC`,
    [actor.tenantId, clientId]
  );
  return NextResponse.json({ notes: result.rows });
}

export async function POST(req: NextRequest) {
  const guard = await requireClientActor();
  if ("error" in guard) return guard.error;
  const { actor } = guard;

  const body = (await req.json().catch(() => null)) as {
    clientId?: string;
    body?: string;
    bookingId?: string | null;
    serviceId?: string | null;
  } | null;
  if (!body?.clientId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!(await canReadClient(pool, actor, body.clientId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const text = noteBodyOrNull(body.body);
  if (!text) {
    return NextResponse.json(
      { error: "Note must be between 1 and 5000 characters" },
      { status: 400 }
    );
  }
  const bookingId = body.bookingId || null;
  const serviceId = body.serviceId || null;
  if (!(await refsBelongToTenant(pool, actor, body.clientId, bookingId, serviceId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const inserted = await pool.query(
    `INSERT INTO client_notes
       (tenant_id, client_id, booking_id, service_id, author_staff_id, body)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [actor.tenantId, body.clientId, bookingId, serviceId, actor.staffId, text]
  );
  return NextResponse.json({ id: inserted.rows[0].id });
}
