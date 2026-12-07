import { requireOwnerTenant } from "@/lib/auth/require-owner-tenant";
import pool from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  try {
    const guard = await requireOwnerTenant();
    if (guard.error) return guard.error;
    const tenant = guard.tenant;

    const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
    if (q.length < 1) {
      return NextResponse.json([]);
    }

    const result = await pool.query(
      `SELECT id, name, email, phone
       FROM clients
       WHERE tenant_id = $1
         AND deleted_at IS NULL
         AND (
           name ILIKE $2
           OR email ILIKE $2
           OR phone ILIKE $2
         )
       ORDER BY name
       LIMIT 8`,
      [tenant.id, `%${q}%`]
    );

    return NextResponse.json(result.rows);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}
