import { findActiveClient, requireClientActor } from "@/lib/client-notes";
import pool from "@/lib/db";
import { NextResponse } from "next/server";

export async function POST(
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

  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    await db.query(
      `DELETE FROM client_notes WHERE client_id = $1 AND tenant_id = $2`,
      [id, guard.actor.tenantId]
    );
    await db.query(
      `UPDATE bookings
       SET client_name = 'Deleted client',
           client_email = NULL,
           client_phone = NULL
       WHERE client_id = $1 AND tenant_id = $2`,
      [id, guard.actor.tenantId]
    );
    await db.query(
      `UPDATE clients
       SET name = '',
           email = NULL,
           phone = NULL,
           birthday = NULL,
           client_info = NULL,
           deleted_at = now(),
           updated_at = now()
       WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`,
      [id, guard.actor.tenantId]
    );
    await db.query("COMMIT");
  } catch (err) {
    await db.query("ROLLBACK");
    throw err;
  } finally {
    db.release();
  }

  return NextResponse.json({ ok: true });
}
