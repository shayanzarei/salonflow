import { requireOwnerTenant } from "@/lib/auth/require-owner-tenant";
import pool from "@/lib/db";
import { NextResponse } from "next/server";

/** Pending claims matched to this owner's tenant (for billing UI). */
export async function GET() {
  const guard = await requireOwnerTenant();
  if (guard.error) return guard.error;

  const result = await pool.query(
    `SELECT id, created_at, customer_email, plan, billing_cycle, status,
            stripe_customer_id, checkout_session_id
     FROM stripe_pending_claims
     WHERE matched_tenant_id = $1 AND status = 'pending'
     ORDER BY created_at DESC`,
    [guard.tenant.id]
  );

  return NextResponse.json({ claims: result.rows });
}
