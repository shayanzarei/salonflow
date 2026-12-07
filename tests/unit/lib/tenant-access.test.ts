import { describe, expect, it } from "vitest";
import {
  canAccessPublicWebsite,
  computeTrialExtensionOnApprove,
  hasBillingEntitlement,
} from "@/lib/tenant-access";

describe("hasBillingEntitlement", () => {
  const now = new Date("2026-06-01T12:00:00Z");

  it("allows a valid trial", () => {
    expect(
      hasBillingEntitlement(
        {
          tenant_status: "trial",
          trial_ends_at: "2026-06-15T12:00:00Z",
          stripe_subscription_id: null,
        },
        now
      )
    ).toBe(true);
  });

  it("blocks an expired trial", () => {
    expect(
      hasBillingEntitlement(
        {
          tenant_status: "trial",
          trial_ends_at: "2026-05-01T12:00:00Z",
          stripe_subscription_id: null,
        },
        now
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
        },
        now
      )
    ).toBe(true);
    expect(
      hasBillingEntitlement(
        {
          tenant_status: "active",
          trial_ends_at: null,
          stripe_subscription_id: null,
        },
        now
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
        },
        now
      )
    ).toBe(false);
  });
});

describe("canAccessPublicWebsite (BILL-01)", () => {
  const now = new Date("2026-06-01T12:00:00Z");

  it("approving a trial tenant conceptually keeps access via trial, not active", () => {
    // After approve: website published, tenant_status still trial.
    expect(
      canAccessPublicWebsite(
        {
          website_status: "published",
          tenant_status: "trial",
          trial_ends_at: "2026-06-20T12:00:00Z",
          stripe_subscription_id: null,
        },
        now
      )
    ).toBe(true);
  });

  it("blocks a published trial tenant whose trial has ended", () => {
    expect(
      canAccessPublicWebsite(
        {
          website_status: "published",
          tenant_status: "trial",
          trial_ends_at: "2026-05-20T12:00:00Z",
          stripe_subscription_id: null,
        },
        now
      )
    ).toBe(false);
  });

  it("moving a paying tenant back to draft keeps billing entitlement but hides the site", () => {
    const paying = {
      tenant_status: "active" as const,
      trial_ends_at: null,
      stripe_subscription_id: "sub_paid",
    };
    expect(hasBillingEntitlement(paying, now)).toBe(true);
    expect(
      canAccessPublicWebsite({ ...paying, website_status: "draft" }, now)
    ).toBe(false);
    expect(
      canAccessPublicWebsite({ ...paying, website_status: "published" }, now)
    ).toBe(true);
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
