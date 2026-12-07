import { requireOwnerTenant } from "@/lib/auth/require-owner-tenant";
import pool from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const guard = await requireOwnerTenant();
  if (guard.error) return guard.error;

  try {
    const formData = await req.formData();
    const booking_id = formData.get("booking_id") as string;

    const deleted = await pool.query(
      `DELETE FROM bookings WHERE id = $1 AND tenant_id = $2`,
      [booking_id, guard.tenant.id]
    );
    if (deleted.rowCount === 0) {
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }

    return NextResponse.redirect(new URL("/bookings", req.url));
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}
