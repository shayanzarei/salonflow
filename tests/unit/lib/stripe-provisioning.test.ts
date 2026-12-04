import { describe, expect, it } from "vitest";
import {
  decideProvisionAction,
  isUuid,
  publicCheckoutSessionView,
} from "@/lib/stripe-provisioning";

describe("decideProvisionAction", () => {
  it("attaches by client_reference_id only (session / owner path)", () => {
    const tenantId = "5f0af5a4-0582-4c11-94bf-5e702ce78bf4";
    expect(
      decideProvisionAction({
        clientReferenceId: tenantId,
        emailMatch: {
          tenantId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          kind: "owner_email",
        },
      })
    ).toEqual({ action: "attach_by_reference", tenantId });
  });

  it("opens a pending claim when email matches owner (b)", () => {
    expect(
      decideProvisionAction({
        clientReferenceId: null,
        emailMatch: {
          tenantId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          kind: "owner_email",
        },
      })
    ).toEqual({
      action: "pending_claim",
      matchedTenantId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      matchKind: "owner_email",
    });
  });

  it("opens a pending claim when email matches staff (b)", () => {
    expect(
      decideProvisionAction({
        clientReferenceId: "",
        emailMatch: {
          tenantId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          kind: "staff_email",
        },
      })
    ).toEqual({
      action: "pending_claim",
      matchedTenantId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      matchKind: "staff_email",
    });
  });

  it("creates a tenant when there is no reference and no email match (c)", () => {
    expect(
      decideProvisionAction({
        clientReferenceId: null,
        emailMatch: null,
      })
    ).toEqual({ action: "create_tenant" });
  });

  it("ignores non-uuid client_reference_id", () => {
    expect(
      decideProvisionAction({
        clientReferenceId: "not-a-uuid",
        emailMatch: null,
      })
    ).toEqual({ action: "create_tenant" });
  });
});

describe("publicCheckoutSessionView (d)", () => {
  it("returns only generic status fields — no tenant or credentials", () => {
    const view = publicCheckoutSessionView({
      status: "complete",
      payment_status: "paid",
      provisioned: true,
      outcome: "pending_claim",
      provisioning_error: null,
    });
    expect(view).toEqual({
      status: "complete",
      payment_status: "paid",
      provisioned: true,
      outcome: "pending_claim",
      provisioning_error: null,
    });
    expect(view).not.toHaveProperty("customer_email");
    expect(view).not.toHaveProperty("tenantId");
    expect(view).not.toHaveProperty("password");
    expect(view).not.toHaveProperty("plan");
  });
});

describe("isUuid", () => {
  it("accepts v4-looking uuids", () => {
    expect(isUuid("5f0af5a4-0582-4c11-94bf-5e702ce78bf4")).toBe(true);
  });
  it("rejects garbage", () => {
    expect(isUuid("cs_test_123")).toBe(false);
  });
});
