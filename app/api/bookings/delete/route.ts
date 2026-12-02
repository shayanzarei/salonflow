import { requireOwnerTenant } from "@/lib/auth/require-owner-tenant";
import pool from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const guard = await requireOwnerTenant();
  if (guard.error) return guard.error;

  try {
    const formData = await req.formData();
    const booking_id = formData.get("booking_id") as string;

    await pool.query(`DELETE FROM bookings WHERE id = $1 AND tenant_id = $2`, [
      booking_id,
      guard.tenant.id,
    ]);

    return NextResponse.redirect(new URL("/bookings", req.url));
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
