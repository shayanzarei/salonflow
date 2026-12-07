/**
 * Pure helpers for Stripe checkout provisioning decisions.
 * Side-effectful work lives in jobs/provisioning.job.ts.
 */

export type EmailMatchKind = "owner_email" | "staff_email";

export type ProvisionDecision =
  | { action: "attach_by_reference"; tenantId: string }
  | { action: "create_tenant" }
  | {
      action: "pending_claim";
      matchedTenantId: string;
      matchKind: EmailMatchKind;
    };

export type EmailMatch = {
  tenantId: string;
  kind: EmailMatchKind;
};

/**
 * Decide what to do after a paid Checkout Session.
 *
 * - If Stripe `client_reference_id` is a tenant UUID (session/owner path),
 *   attach by that id only — never by email.
 * - Else if the checkout email matches an existing owner or staff → pending claim.
 * - Else create a new tenant.
 */
export function decideProvisionAction(input: {
  clientReferenceId: string | null | undefined;
  emailMatch: EmailMatch | null;
}): ProvisionDecision {
  const ref = input.clientReferenceId?.trim() || null;
  if (ref && isUuid(ref)) {
    return { action: "attach_by_reference", tenantId: ref };
  }
  if (input.emailMatch) {
    return {
      action: "pending_claim",
      matchedTenantId: input.emailMatch.tenantId,
      matchKind: input.emailMatch.kind,
    };
  }
  return { action: "create_tenant" };
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

/** Fields safe to return from GET /api/stripe/checkout/session. */
export function publicCheckoutSessionView(input: {
  status: string | null;
  payment_status: string | null;
  provisioned: boolean;
  outcome?: string | null;
  provisioning_error?: string | null;
}) {
  return {
    status: input.status,
    payment_status: input.payment_status,
    provisioned: input.provisioned,
    outcome: input.outcome ?? null,
    provisioning_error: input.provisioning_error ?? null,
  };
}
