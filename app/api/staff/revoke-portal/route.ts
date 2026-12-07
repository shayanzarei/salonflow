import { requireOwnerTenant } from "@/lib/auth/require-owner-tenant";
import pool from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const guard = await requireOwnerTenant();
  if (guard.error) return guard.error;

  try {
    const formData = await req.formData();
    const staff_id = formData.get("staff_id") as string;

    await pool.query(
      `UPDATE staff SET password_hash = NULL WHERE id = $1 AND tenant_id = $2`,
      [staff_id, guard.tenant.id]
    );

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}
