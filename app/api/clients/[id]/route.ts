import { findActiveClient, requireClientActor } from "@/lib/client-notes";
import { cleanClientEmail } from "@/lib/clients";
import pool from "@/lib/db";
import { normalizePhoneInput } from "@/lib/phone";
import { NextRequest, NextResponse } from "next/server";

export async function POST(
  req: NextRequest,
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

  const payload = (await req.json().catch(() => null)) as {
    name?: string;
    email?: string | null;
    phone?: string | null;
  } | null;
  const name = payload?.name?.trim() ?? "";
  if (!name) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }
  const email = cleanClientEmail(payload?.email);
  const phone = normalizePhoneInput(payload?.phone);

  try {
    await pool.query(
      `UPDATE clients
       SET name = $1, email = $2, phone = $3, updated_at = now()
       WHERE id = $4 AND tenant_id = $5 AND deleted_at IS NULL`,
      [name, email, phone, id, guard.actor.tenantId]
    );
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "23505") {
      return NextResponse.json(
        { error: "Another client already uses this email" },
        { status: 409 }
      );
    }
    throw err;
  }
  return NextResponse.json({ ok: true });
}
