import { describe, expect, it } from "vitest";
import {
  canAccessPublicWebsite,
  computeTrialExtensionOnApprove,
  hasBetaAccess,
  hasBillingEntitlement,
  isBetaModeEnabled,
  resolveAccessState,
} from "@/lib/tenant-access";

describe("isBetaModeEnabled", () => {
  it("is on unless BETA_MODE is explicitly false", () => {
    expect(isBetaModeEnabled({} as unknown as NodeJS.ProcessEnv)).toBe(true);
    expect(
      isBetaModeEnabled({ BETA_MODE: "true" } as unknown as NodeJS.ProcessEnv)
    ).toBe(true);
    expect(
      isBetaModeEnabled({ BETA_MODE: "false" } as unknown as NodeJS.ProcessEnv)
    ).toBe(false);
  });
});

describe("hasBillingEntitlement", () => {
  const now = new Date("2026-06-01T12:00:00Z");

  it("allows a valid trial", () => {
    expect(
      hasBillingEntitlement(
        {
          tenant_status: "trial",
          trial_ends_at: "2026-06-15T12:00:00Z",
          stripe_subscription_id: null,
          website_status: "draft",
        },
        now,
        { betaMode: false }
      )
    ).toBe(true);
  });

  it("blocks an expired trial when beta is off", () => {
    expect(
      hasBillingEntitlement(
        {
          tenant_status: "trial",
          trial_ends_at: "2026-05-01T12:00:00Z",
          stripe_subscription_id: null,
          website_status: "draft",
        },
        now,
        { betaMode: false }
      )
    ).toBe(false);
  });

  it("allows active only with a paid Stripe subscription id", () => {
    expect(
      hasBillingEntitlement(
        {
          tenant_status: "active",
          trial_ends_at: null,
          stripe_subscription_id: "sub_123",
          website_status: "published",
        },
        now,
        { betaMode: false }
      )
    ).toBe(true);
    expect(
      hasBillingEntitlement(
        {
          tenant_status: "active",
          trial_ends_at: null,
          stripe_subscription_id: null,
          website_status: "draft",
        },
        now,
        { betaMode: false }
      )
    ).toBe(false);
  });

  it("blocks suspended even with a subscription id left over", () => {
    expect(
      hasBillingEntitlement(
        {
          tenant_status: "suspended",
          trial_ends_at: null,
          stripe_subscription_id: "sub_123",
          website_status: "published",
        },
        now,
        { betaMode: true }
      )
    ).toBe(false);
  });
});

describe("BW-02 beta access", () => {
  const now = new Date("2026-06-01T12:00:00Z");

  it("beta on + trial ended + approved = access", () => {
    const tenant = {
      tenant_status: "trial",
      trial_ends_at: "2026-05-01T12:00:00Z",
      stripe_subscription_id: null,
      website_status: "published",
    };
    expect(hasBetaAccess(tenant, true)).toBe(true);
    expect(hasBillingEntitlement(tenant, now, { betaMode: true })).toBe(true);
    expect(canAccessPublicWebsite(tenant, now, { betaMode: true })).toBe(true);
  });

  it("beta off + trial ended + no subscription = no access", () => {
    const tenant = {
      tenant_status: "trial",
      trial_ends_at: "2026-05-01T12:00:00Z",
      stripe_subscription_id: null,
      website_status: "published",
    };
    expect(hasBillingEntitlement(tenant, now, { betaMode: false })).toBe(false);
    expect(canAccessPublicWebsite(tenant, now, { betaMode: false })).toBe(
      false
    );
  });

  it("beta on + trial ended + not approved = no access", () => {
    expect(
      hasBillingEntitlement(
        {
          tenant_status: "trial",
          trial_ends_at: "2026-05-01T12:00:00Z",
          stripe_subscription_id: null,
          website_status: "draft",
        },
        now,
        { betaMode: true }
      )
    ).toBe(false);
    expect(
      hasBillingEntitlement(
        {
          tenant_status: "trial",
          trial_ends_at: "2026-05-01T12:00:00Z",
          stripe_subscription_id: null,
          website_status: "pending_approval",
        },
        now,
        { betaMode: true }
      )
    ).toBe(false);
  });
});

describe("canAccessPublicWebsite (BILL-01)", () => {
  const now = new Date("2026-06-01T12:00:00Z");

  it("approving a trial tenant conceptually keeps access via trial, not active", () => {
    expect(
      canAccessPublicWebsite(
        {
          website_status: "published",
          tenant_status: "trial",
          trial_ends_at: "2026-06-20T12:00:00Z",
          stripe_subscription_id: null,
        },
        now,
        { betaMode: false }
      )
    ).toBe(true);
  });

  it("blocks a published trial tenant whose trial has ended when beta is off", () => {
    expect(
      canAccessPublicWebsite(
        {
          website_status: "published",
          tenant_status: "trial",
          trial_ends_at: "2026-05-20T12:00:00Z",
          stripe_subscription_id: null,
        },
        now,
        { betaMode: false }
      )
    ).toBe(false);
  });

  it("moving a paying tenant back to draft keeps billing entitlement but hides the site", () => {
    const paying = {
      tenant_status: "active" as const,
      trial_ends_at: null,
      stripe_subscription_id: "sub_paid",
      website_status: "published" as const,
    };
    expect(hasBillingEntitlement(paying, now, { betaMode: false })).toBe(true);
    expect(
      canAccessPublicWebsite(
        { ...paying, website_status: "draft" },
        now,
        { betaMode: false }
      )
    ).toBe(false);
    expect(
      canAccessPublicWebsite(paying, now, { betaMode: false })
    ).toBe(true);
  });
});

describe("resolveAccessState (BW-03)", () => {
  const now = new Date("2026-06-01T12:00:00Z");

  it("returns beta for approved tenants while beta is on", () => {
    expect(
      resolveAccessState(
        {
          tenant_status: "trial",
          trial_ends_at: "2026-06-20T12:00:00Z",
          website_status: "published",
          stripe_subscription_id: null,
        },
        now,
        { betaMode: true }
      )
    ).toEqual({ kind: "beta" });
  });

  it("returns trial with days for unapproved tenants", () => {
    expect(
      resolveAccessState(
        {
          tenant_status: "trial",
          trial_ends_at: "2026-06-11T12:00:00Z",
          website_status: "draft",
          stripe_subscription_id: null,
        },
        now,
        { betaMode: true }
      )
    ).toEqual({ kind: "trial", daysLeft: 10 });
  });

  it("returns paid when active with subscription", () => {
    expect(
      resolveAccessState(
        {
          tenant_status: "active",
          trial_ends_at: null,
          website_status: "published",
          stripe_subscription_id: "sub_x",
        },
        now,
        { betaMode: false }
      )
    ).toEqual({ kind: "paid" });
  });

  it("returns expired when trial ended and not beta-approved", () => {
    expect(
      resolveAccessState(
        {
          tenant_status: "trial",
          trial_ends_at: "2026-05-01T12:00:00Z",
          website_status: "draft",
          stripe_subscription_id: null,
        },
        now,
        { betaMode: true }
      )
    ).toEqual({ kind: "expired" });
  });
});

describe("computeTrialExtensionOnApprove", () => {
  const now = new Date("2026-06-01T12:00:00Z");

  it("extends when fewer than 14 days remain", () => {
    const result = computeTrialExtensionOnApprove({
      tenantStatus: "trial",
      trialEndsAt: "2026-06-05T12:00:00Z",
      now,
    });
    expect(result).not.toBeNull();
    expect(result!.previousEndsAt.toISOString()).toBe("2026-06-05T12:00:00.000Z");
    expect(result!.nextEndsAt.toISOString()).toBe("2026-06-15T12:00:00.000Z");
  });

  it("does not shorten a longer remaining trial", () => {
    expect(
      computeTrialExtensionOnApprove({
        tenantStatus: "trial",
        trialEndsAt: "2026-07-01T12:00:00Z",
        now,
      })
    ).toBeNull();
  });

  it("skips non-trial tenants", () => {
    expect(
      computeTrialExtensionOnApprove({
        tenantStatus: "active",
        trialEndsAt: "2026-06-05T12:00:00Z",
        now,
      })
    ).toBeNull();
  });
});
