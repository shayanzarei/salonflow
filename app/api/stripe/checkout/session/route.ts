import { runProvisioningJob } from "@/jobs/provisioning.job";
import { publicCheckoutSessionView } from "@/lib/stripe-provisioning";
import { getStripeClient } from "@/lib/stripe";
import { NextRequest, NextResponse } from "next/server";

/**
 * Public read of a Checkout Session for the marketing success page.
 *
 * Retrieves the session from Stripe server-side. If paid, runs idempotent
 * provisioning. Returns only a generic status — never tenant rows or credentials.
 */
export async function GET(request: NextRequest) {
  const sessionId = request.nextUrl.searchParams.get("session_id")?.trim();
  if (!sessionId || !sessionId.startsWith("cs_")) {
    return NextResponse.json({ error: "Invalid session." }, { status: 400 });
  }

  try {
    const stripe = getStripeClient();
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    const isPaid =
      session.status === "complete" &&
      (session.payment_status === "paid" ||
        session.payment_status === "no_payment_required");

    let provisioned = false;
    let outcome: string | null = null;
    let provisioningFailed = false;

    if (isPaid) {
      const customerEmail =
        session.customer_details?.email ?? session.customer_email ?? null;
      const customerId =
        typeof session.customer === "string" ? session.customer : null;
      const subscriptionId =
        typeof session.subscription === "string" ? session.subscription : null;

      if (customerId && customerEmail) {
        try {
          const result = await runProvisioningJob({
            checkoutSessionId: sessionId,
            stripeCustomerId: customerId,
            customerEmail,
            stripeSubscriptionId: subscriptionId,
            plan: session.metadata?.plan ?? null,
            billingCycle: session.metadata?.billingCycle ?? null,
            clientReferenceId: session.client_reference_id ?? null,
          });
          provisioned = result.ok;
          outcome = result.ok ? result.outcome : null;
          if (!result.ok) {
            provisioningFailed = true;
            console.error("[checkout/session] provisioning declined", result.reason);
          }
        } catch (err) {
          provisioningFailed = true;
          console.error("[checkout/session] provisioning error", err);
        }
      }
    }

    return NextResponse.json(
      publicCheckoutSessionView({
        status: session.status,
        payment_status: session.payment_status,
        provisioned,
        outcome,
        provisioning_error: provisioningFailed ? "failed" : null,
      })
    );
  } catch (error: unknown) {
    console.error("[checkout/session] retrieve failed", error);
    return NextResponse.json(
      { error: "Could not load checkout session." },
      { status: 404 }
    );
  }
}
