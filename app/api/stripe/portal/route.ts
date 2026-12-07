import { requireOwnerTenant } from "@/lib/auth/require-owner-tenant";
import { getStripeClient } from "@/lib/stripe";
import { NextRequest, NextResponse } from "next/server";

/**
 * POST /api/stripe/portal
 *
 * Creates a Stripe Billing Portal session for the signed-in owner tenant only.
 */
export async function POST(request: NextRequest) {
  try {
    const guard = await requireOwnerTenant();
    if (guard.error) return guard.error;

    const tenant = guard.tenant;
    if (!tenant.stripe_customer_id) {
      return NextResponse.json(
        { error: "No billing account found. Please subscribe first." },
        { status: 400 }
      );
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || request.nextUrl.origin;
    const returnUrl = `${appUrl.replace(/\/$/, "")}/settings/billing`;

    const stripe = getStripeClient();
    const session = await stripe.billingPortal.sessions.create({
      customer: tenant.stripe_customer_id,
      return_url: returnUrl,
    });

    return NextResponse.json({ url: session.url });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to create portal session.";
    console.error("[stripe portal]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
