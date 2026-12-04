import { requireOwnerTenant } from "@/lib/auth/require-owner-tenant";
import pool from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const guard = await requireOwnerTenant();
  if (guard.error) return guard.error;
  const tenant = guard.tenant;

  const body = await req.json();
  const id = body.id as string;
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  // Unlink services first (FK is SET NULL so just confirm ownership)
  await pool.query(
    `DELETE FROM service_categories WHERE id = $1 AND tenant_id = $2`,
    [id, tenant.id]
  );

  return NextResponse.json({ ok: true });
}
