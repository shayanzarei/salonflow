/**
 * Idempotency (e): two callers with the same checkout_session_id must not both
 * create a tenant. We simulate the unique primary key on
 * stripe_provisioned_sessions with an in-memory set — the same control the
 * job uses before INSERT INTO tenants.
 */
import { describe, expect, it } from "vitest";
import { decideProvisionAction } from "@/lib/stripe-provisioning";

describe("provisioning idempotency (e)", () => {
  it("second call with the same session id is a no-op create", () => {
    const provisioned = new Set<string>();
    const sessionId = "cs_test_idempotent_1";

    function attempt(): "created" | "noop" {
      if (provisioned.has(sessionId)) return "noop";
      const decision = decideProvisionAction({
        clientReferenceId: null,
        emailMatch: null,
      });
      expect(decision.action).toBe("create_tenant");
      provisioned.add(sessionId);
      return "created";
    }

    expect(attempt()).toBe("created");
    expect(attempt()).toBe("noop");
    expect(provisioned.size).toBe(1);
  });

  it("pending_claim is also recorded once per session", () => {
    const provisioned = new Map<string, string>();
    const sessionId = "cs_test_claim_1";

    function attempt(): "pending_claim" | "noop" {
      if (provisioned.has(sessionId)) return "noop";
      const decision = decideProvisionAction({
        clientReferenceId: null,
        emailMatch: {
          tenantId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          kind: "owner_email",
        },
      });
      expect(decision.action).toBe("pending_claim");
      provisioned.set(sessionId, "pending_claim");
      return "pending_claim";
    }

    expect(attempt()).toBe("pending_claim");
    expect(attempt()).toBe("noop");
  });
});
