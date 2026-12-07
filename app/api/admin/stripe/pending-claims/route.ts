import { requireAdmin } from "@/lib/auth/require-admin";
import pool from "@/lib/db";
import { NextResponse } from "next/server";

/** List pending Stripe subscription claims for ops. */
export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const result = await pool.query(
    `SELECT c.*, t.name AS matched_tenant_name, t.slug AS matched_tenant_slug
     FROM stripe_pending_claims c
     LEFT JOIN tenants t ON t.id = c.matched_tenant_id
     WHERE c.status = 'pending'
     ORDER BY c.created_at DESC
     LIMIT 200`
  );

  return NextResponse.json({ claims: result.rows });
}
