/**
 * Single entitlement helpers for public site + dashboard gating.
 *
 * Public site access requires website_status === "published" AND a live
 * billing entitlement (valid trial XOR paid subscription XOR beta access).
 *
 * BW-02: while BETA_MODE is on, an admin-approved (published) tenant keeps
 * access after trial_ends_at. Unapproved tenants still expire.
 */

export type BillingEntitlementTenant = {
  tenant_status: string;
  trial_ends_at: string | Date | null;
  stripe_subscription_id?: string | null;
  /** Required for BW-02 beta access (published = admin-approved). */
  website_status?: string | null;
};

export type PublicWebsiteTenant = BillingEntitlementTenant & {
  website_status: string;
};

/**
 * Beta is on unless BETA_MODE is explicitly "false".
 * Server-only. Client UIs receive the boolean as a prop (BW-02b).
 */
export function isBetaModeEnabled(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return env.BETA_MODE !== "false";
}

/** Admin-approved site during private beta → keep access after trial ends. */
export function hasBetaAccess(
  tenant: Pick<BillingEntitlementTenant, "website_status">,
  betaMode: boolean = isBetaModeEnabled()
): boolean {
  return betaMode && tenant.website_status === "published";
}

/** Trial still open, or active with a paid Stripe subscription id, or beta access. */
export function hasBillingEntitlement(
  tenant: BillingEntitlementTenant,
  now: Date = new Date(),
  opts?: { betaMode?: boolean }
): boolean {
  if (tenant.tenant_status === "suspended") {
    return false;
  }

  const hasPaidSub = Boolean(tenant.stripe_subscription_id?.trim());
  if (tenant.tenant_status === "active" && hasPaidSub) {
    return true;
  }

  if (tenant.tenant_status === "trial" && tenant.trial_ends_at) {
    if (new Date(tenant.trial_ends_at).getTime() > now.getTime()) {
      return true;
    }
  }

  const betaMode = opts?.betaMode ?? isBetaModeEnabled();
  if (hasBetaAccess(tenant, betaMode)) {
    return true;
  }

  return false;
}

/**
 * Public booking site / public APIs.
 * Must stay in lock-step with page gates and availability/bookings APIs.
 */
export function canAccessPublicWebsite(
  tenant: PublicWebsiteTenant,
  now: Date = new Date(),
  opts?: { betaMode?: boolean }
): boolean {
  if (tenant.website_status !== "published") {
    return false;
  }
  return hasBillingEntitlement(tenant, now, opts);
}

/**
 * Single UI/billing access state (BW-03).
 * Prefer this over ad-hoc trial/beta/paid banners.
 */
export type AccessState =
  | { kind: "suspended" }
  | { kind: "paid" }
  | { kind: "beta" }
  | { kind: "trial"; daysLeft: number }
  | { kind: "expired" };

export function resolveAccessState(
  tenant: BillingEntitlementTenant,
  now: Date = new Date(),
  opts?: { betaMode?: boolean }
): AccessState {
  if (tenant.tenant_status === "suspended") {
    return { kind: "suspended" };
  }

  const hasPaidSub = Boolean(tenant.stripe_subscription_id?.trim());
  if (tenant.tenant_status === "active" && hasPaidSub) {
    return { kind: "paid" };
  }

  const betaMode = opts?.betaMode ?? isBetaModeEnabled();
  // Approved + beta wins over a remaining trial countdown (no "X days left").
  if (hasBetaAccess(tenant, betaMode)) {
    return { kind: "beta" };
  }

  if (tenant.tenant_status === "trial" && tenant.trial_ends_at) {
    const endsAt = new Date(tenant.trial_ends_at).getTime();
    if (!Number.isNaN(endsAt) && endsAt > now.getTime()) {
      const daysLeft = Math.max(
        1,
        Math.ceil((endsAt - now.getTime()) / (1000 * 60 * 60 * 24))
      );
      return { kind: "trial", daysLeft };
    }
  }

  return { kind: "expired" };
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
