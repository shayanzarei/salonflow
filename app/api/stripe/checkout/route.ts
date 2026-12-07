import { requireOwnerTenant } from "@/lib/auth/require-owner-tenant";
import { rateLimit } from "@/lib/rate-limit";
import { getStripeClient } from "@/lib/stripe";
import { insertStripePaymentLog } from "@/lib/stripe-payment-logs";
import { isBetaModeEnabled } from "@/lib/tenant-access";
import { NextRequest, NextResponse } from "next/server";

type PlanId = "solo" | "hub" | "agency";
type BillingCycle = "monthly" | "annual";

const PRICE_ENV_MAP: Record<PlanId, Record<BillingCycle, string | undefined>> = {
  solo: {
    monthly: process.env.STRIPE_PRICE_SOLO_MONTHLY,
    annual: process.env.STRIPE_PRICE_SOLO_ANNUAL,
  },
  hub: {
    monthly: process.env.STRIPE_PRICE_HUB_MONTHLY,
    annual: process.env.STRIPE_PRICE_HUB_ANNUAL,
  },
  agency: {
    monthly: process.env.STRIPE_PRICE_AGENCY_MONTHLY,
    annual: process.env.STRIPE_PRICE_AGENCY_ANNUAL,
  },
};

const VALID_PLANS = new Set<PlanId>(["solo", "hub", "agency"]);
const VALID_CYCLES = new Set<BillingCycle>(["monthly", "annual"]);

export async function POST(request: NextRequest) {
  if (isBetaModeEnabled()) {
    return NextResponse.json(
      {
        error:
          "SoloHub is currently in private beta. Paid plans are not yet available — please contact us at hello@solohub.nl for early access.",
      },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as {
      plan?: string;
      billingCycle?: string;
      // Intentionally ignored if present — never trust client price IDs / tenant ids.
      email?: string;
      trialEndsAt?: string;
      tenant_id?: string;
      priceId?: string;
    };

    const plan = (body.plan ?? "").toLowerCase() as PlanId;
    const billingCycle = (body.billingCycle ?? "").toLowerCase() as BillingCycle;

    if (!VALID_PLANS.has(plan) || !VALID_CYCLES.has(billingCycle)) {
      return NextResponse.json({ error: "Invalid plan selection." }, { status: 400 });
    }

    const priceId = PRICE_ENV_MAP[plan][billingCycle];
    if (!priceId) {
      return NextResponse.json(
        { error: `Stripe price not configured for ${plan} (${billingCycle}).` },
        { status: 500 }
      );
    }

    const ownerGuard = await requireOwnerTenant();
    const ownerTenant =
      "tenant" in ownerGuard && ownerGuard.tenant ? ownerGuard.tenant : null;

    // Public (no session) path is rate-limited; owner upgrades are not.
    if (!ownerTenant) {
      const ip =
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        request.headers.get("x-real-ip") ||
        "unknown";
      const limited = rateLimit({
        key: `stripe-checkout:${ip}`,
        limit: 10,
        windowMs: 60_000,
      });
      if (!limited.ok) {
        return NextResponse.json(
          { error: "Too many requests. Try again shortly." },
          {
            status: 429,
            headers: { "Retry-After": String(limited.retryAfterSec) },
          }
        );
      }
    }

    // Trial carry-over: only for logged-in owners, from the tenant row — never body.trialEndsAt.
    let trialEnd: number | undefined;
    let clientReferenceId: string | undefined;
    let customerEmail: string | undefined;
    let existingCustomerId: string | undefined;

    if (ownerTenant) {
      clientReferenceId = ownerTenant.id;
      customerEmail = ownerTenant.owner_email?.trim().toLowerCase() || undefined;
      existingCustomerId = ownerTenant.stripe_customer_id || undefined;

      if (ownerTenant.trial_ends_at) {
        const trialTs = Math.floor(
          new Date(ownerTenant.trial_ends_at).getTime() / 1000
        );
        const nowTs = Math.floor(Date.now() / 1000);
        if (trialTs > nowTs) {
          trialEnd = trialTs;
        }
      }
    }

    const stripe = getStripeClient();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || request.nextUrl.origin;
    const baseUrl = appUrl.replace(/\/$/, "");

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${baseUrl}/pricing/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/pricing/checkout/cancel`,
      ...(existingCustomerId
        ? { customer: existingCustomerId }
        : customerEmail
          ? { customer_email: customerEmail }
          : {}),
      ...(clientReferenceId ? { client_reference_id: clientReferenceId } : {}),
      allow_promotion_codes: true,
      subscription_data: {
        ...(trialEnd ? { trial_end: trialEnd } : {}),
        metadata: { plan, billingCycle },
      },
      metadata: {
        plan,
        billingCycle,
      },
    });

    await insertStripePaymentLog({
      source: "api",
      event_type: "checkout.session.created",
      checkout_session_id: session.id,
      customer_email: customerEmail ?? null,
      plan,
      billing_cycle: billingCycle,
      payment_status: session.payment_status,
      livemode: session.livemode,
      metadata: {
        price_id: priceId,
        path: ownerTenant ? "owner" : "public",
      },
    });

    return NextResponse.json({ url: session.url });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to create checkout session.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
