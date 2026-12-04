import { requireOwnerTenant } from "@/lib/auth/require-owner-tenant";
import { linkPendingClaim } from "@/jobs/provisioning.job";
import { isUuid } from "@/lib/stripe-provisioning";
import { NextRequest, NextResponse } from "next/server";

/** Owner links a pending Stripe claim to their own tenant. */
export async function POST(request: NextRequest) {
  const guard = await requireOwnerTenant();
  if (guard.error) return guard.error;

  const body = (await request.json().catch(() => ({}))) as { claimId?: string };
  const claimId = body.claimId?.trim() ?? "";
  if (!isUuid(claimId)) {
    return NextResponse.json({ error: "Invalid claim id" }, { status: 400 });
  }

  const result = await linkPendingClaim({
    claimId,
    tenantId: guard.tenant.id,
  });

  if (!result.ok) {
    const status = result.reason === "forbidden" ? 403 : 404;
    return NextResponse.json({ error: result.reason }, { status });
  }

  return NextResponse.json({ ok: true });
}
