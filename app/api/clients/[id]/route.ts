import { findActiveClient, requireClientActor } from "@/lib/client-notes";
import {
  cleanBirthday,
  cleanClientInfo,
  isValidClientEmail,
} from "@/lib/client-stats";
import { cleanClientEmail } from "@/lib/clients";
import pool from "@/lib/db";
import { isValidPhone, normalizePhoneInput } from "@/lib/phone";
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
    birthday?: string | null;
    clientInfo?: string | null;
  } | null;
  const name = payload?.name?.trim() ?? "";
  if (!name) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }
  const email = cleanClientEmail(payload?.email);
  if (email && !isValidClientEmail(email)) {
    return NextResponse.json({ error: "email_invalid" }, { status: 400 });
  }
  if (!isValidPhone(payload?.phone)) {
    return NextResponse.json({ error: "phone_invalid" }, { status: 400 });
  }
  const phone = normalizePhoneInput(payload?.phone);
  const birthday = cleanBirthday(payload?.birthday);
  if (birthday === "invalid") {
    return NextResponse.json({ error: "birthday_invalid" }, { status: 400 });
  }
  const clientInfo = cleanClientInfo(payload?.clientInfo);
  if (clientInfo === "invalid") {
    return NextResponse.json({ error: "info_invalid" }, { status: 400 });
  }

  if (email) {
    const taken = await pool.query(
      `SELECT id, name
       FROM clients
       WHERE tenant_id = $1
         AND deleted_at IS NULL
         AND id <> $2
         AND lower(email) = lower($3)
       LIMIT 1`,
      [guard.actor.tenantId, id, email]
    );
    const other = taken.rows[0] as { id: string; name: string } | undefined;
    if (other) {
      return NextResponse.json(
        { error: "email_taken", otherClient: { id: other.id, name: other.name } },
        { status: 409 }
      );
    }
  }

  await pool.query(
    `UPDATE clients
     SET name = $1,
         email = $2,
         phone = $3,
         birthday = $4,
         client_info = $5,
         updated_at = now()
     WHERE id = $6 AND tenant_id = $7 AND deleted_at IS NULL`,
    [name, email, phone, birthday, clientInfo, id, guard.actor.tenantId]
  );
  return NextResponse.json({ ok: true });
}
