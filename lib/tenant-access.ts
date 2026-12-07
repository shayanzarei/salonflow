/**
 * BILL-01 — single entitlement helpers for public site + dashboard gating.
 *
 * Public site access requires website_status === "published" AND a live
 * billing entitlement (valid trial XOR active paid subscription).
 *
 * website_status is controlled by admin approval; tenant_status / Stripe
 * subscription are controlled by Stripe webhook + provisioning (and the
 * optional admin lifecycle override).
 */

export type BillingEntitlementTenant = {
  tenant_status: string;
  trial_ends_at: string | Date | null;
  stripe_subscription_id?: string | null;
};

export type PublicWebsiteTenant = BillingEntitlementTenant & {
  website_status: string;
};

/** Trial still open, or active with a paid Stripe subscription id. */
export function hasBillingEntitlement(
  tenant: BillingEntitlementTenant,
  now: Date = new Date()
): boolean {
  if (tenant.tenant_status === "suspended") {
    return false;
  }

  const hasPaidSub = Boolean(tenant.stripe_subscription_id?.trim());
  if (tenant.tenant_status === "active" && hasPaidSub) {
    return true;
  }

  if (tenant.tenant_status === "trial" && tenant.trial_ends_at) {
    return new Date(tenant.trial_ends_at).getTime() > now.getTime();
  }

  return false;
}

/**
 * Public booking site / public APIs.
 * Must stay in lock-step with page gates and availability/bookings APIs.
 */
export function canAccessPublicWebsite(
  tenant: PublicWebsiteTenant,
  now: Date = new Date()
): boolean {
  if (tenant.website_status !== "published") {
    return false;
  }
  return hasBillingEntitlement(tenant, now);
}

/** Minimum remaining trial length granted on website approval (BILL-01). */
export const APPROVAL_MIN_TRIAL_DAYS = 14;

/**
 * If approving a trial tenant with fewer than 14 days left, extend
 * trial_ends_at to now + 14 days. Returns null when no change is needed.
 */
export function computeTrialExtensionOnApprove(opts: {
  tenantStatus: string;
  trialEndsAt: string | Date | null;
  now?: Date;
}): { previousEndsAt: Date; nextEndsAt: Date } | null {
  if (opts.tenantStatus !== "trial") return null;
  if (!opts.trialEndsAt) return null;

  const now = opts.now ?? new Date();
  const previousEndsAt = new Date(opts.trialEndsAt);
  if (Number.isNaN(previousEndsAt.getTime())) return null;

  const minEndsAt = new Date(
    now.getTime() + APPROVAL_MIN_TRIAL_DAYS * 24 * 60 * 60 * 1000
  );
  if (previousEndsAt.getTime() >= minEndsAt.getTime()) {
    return null;
  }

  return { previousEndsAt, nextEndsAt: minEndsAt };
}
