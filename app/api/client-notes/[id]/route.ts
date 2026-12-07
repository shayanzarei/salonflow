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
  const payload = (await req.json().catch(() => null)) as {
    body?: string;
    pinned?: boolean;
  } | null;
  const updates: string[] = [];
  const values: unknown[] = [];
  if (typeof payload?.pinned === "boolean") {
    values.push(payload.pinned);
    updates.push(`pinned = $${values.length}`);
  }
  if (payload && "body" in payload) {
    const text = noteBodyOrNull(payload.body);
    if (!text) {
      return NextResponse.json(
        { error: "Note must be between 1 and 5000 characters" },
        { status: 400 }
      );
    }
    values.push(text);
    updates.push(`body = $${values.length}`);
    updates.push("updated_at = now()");
  }
  if (updates.length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }
  values.push(id, guard.actor.tenantId);
  await pool.query(
    `UPDATE client_notes
     SET ${updates.join(", ")}
     WHERE id = $${values.length - 1} AND tenant_id = $${values.length}`,
    values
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
