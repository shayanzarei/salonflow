import { noteBodyOrNull, noteWriteAccess, requireClientActor } from "@/lib/client-notes";
import pool from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireClientActor();
  if ("error" in guard) return guard.error;
  const { id } = await context.params;
  const access = await noteWriteAccess(pool, guard.actor, id);
  if (access === "missing") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (access === "forbidden") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const payload = (await req.json().catch(() => null)) as { body?: string } | null;
  const text = noteBodyOrNull(payload?.body);
  if (!text) {
    return NextResponse.json(
      { error: "Note must be between 1 and 5000 characters" },
      { status: 400 }
    );
  }
  await pool.query(
    `UPDATE client_notes
     SET body = $1, updated_at = now()
     WHERE id = $2 AND tenant_id = $3`,
    [text, id, guard.actor.tenantId]
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireClientActor();
  if ("error" in guard) return guard.error;
  const { id } = await context.params;
  const access = await noteWriteAccess(pool, guard.actor, id);
  if (access === "missing") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (access === "forbidden") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await pool.query(
    `DELETE FROM client_notes WHERE id = $1 AND tenant_id = $2`,
    [id, guard.actor.tenantId]
  );
  return NextResponse.json({ ok: true });
}
