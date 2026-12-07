import { requireOwnerTenant } from "@/lib/auth/require-owner-tenant";
import pool from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  try {
    const guard = await requireOwnerTenant();
    if (guard.error) return guard.error;
    const tenant = guard.tenant;

    const q = req.nextUrl.searchParams.get("q") ?? "";

    const result = await pool.query(
      `SELECT DISTINCT ON (client_email)
         client_name,
         client_email,
         client_phone
       FROM bookings
       WHERE tenant_id = $1
         AND client_name ILIKE $2
       ORDER BY client_email, created_at DESC
       LIMIT 5`,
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
