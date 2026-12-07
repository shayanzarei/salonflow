import { beforeEach, describe, expect, it, vi } from "vitest";

const requireAdmin = vi.fn();
const queryFn = vi.fn();
const sendEmail = vi.fn();

vi.mock("@/lib/auth/require-admin", () => ({
  requireAdmin: (...args: unknown[]) => requireAdmin(...args),
}));

vi.mock("@/lib/db", () => ({
  default: {
    query: (...args: unknown[]) => queryFn(...args),
  },
}));

vi.mock("@/lib/emails/send", () => ({
  sendEmail: (...args: unknown[]) => sendEmail(...args),
}));

import { POST } from "@/app/api/admin/tenants/website-status/route";

function formRequest(fields: Record<string, string>) {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.set(k, v);
  return new Request("http://localhost:3000/api/admin/tenants/website-status", {
    method: "POST",
    body,
  }) as unknown as import("next/server").NextRequest;
}

beforeEach(() => {
  requireAdmin.mockReset();
  queryFn.mockReset();
  sendEmail.mockReset();
  requireAdmin.mockResolvedValue({ error: null, admin: { id: "admin" } });
  sendEmail.mockResolvedValue(true);
});

describe("POST /api/admin/tenants/website-status (BILL-01)", () => {
  it("approving a trial tenant does not write tenant_status", async () => {
    queryFn
      .mockResolvedValueOnce({
        rows: [
          {
            id: "t1",
            name: "Demo",
            slug: "demo",
            owner_email: "owner@example.com",
            owner_first_name: "Ada",
            tenant_status: "trial",
            trial_ends_at: "2026-12-20T00:00:00Z",
            website_status: "pending_approval",
            iana_timezone: "Europe/Amsterdam",
          },
        ],
      })
      .mockResolvedValueOnce({ rowCount: 1 });

    const res = await POST(
      formRequest({
        tenant_id: "t1",
        website_status: "published",
      })
    );

    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);

    const updateCall = queryFn.mock.calls[1];
    const sql = String(updateCall[0]);
    expect(sql).toMatch(/website_status/);
    expect(sql).not.toMatch(/tenant_status/);
    expect(sendEmail).toHaveBeenCalledOnce();
    expect(sendEmail.mock.calls[0][0].subject).toMatch(/live/i);
  });

  it("moving a paying tenant to draft keeps billing fields out of the UPDATE", async () => {
    queryFn
      .mockResolvedValueOnce({
        rows: [
          {
            id: "t2",
            name: "Paid Salon",
            slug: "paid",
            owner_email: "paid@example.com",
            owner_first_name: "Bea",
            tenant_status: "active",
            trial_ends_at: null,
            website_status: "published",
            iana_timezone: "Europe/Amsterdam",
          },
        ],
      })
      .mockResolvedValueOnce({ rowCount: 1 });

    const res = await POST(
      formRequest({
        tenant_id: "t2",
        website_status: "draft",
        website_review_note: "Please fix the hero photo.",
      })
    );

    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);

    const sql = String(queryFn.mock.calls[1][0]);
    expect(sql).toMatch(/website_status/);
    expect(sql).not.toMatch(/tenant_status/);
    expect(sql).not.toMatch(/stripe_subscription_id/);
    expect(sendEmail).toHaveBeenCalledOnce();
    expect(sendEmail.mock.calls[0][0].subject).toMatch(/changes|aanpassingen/i);
  });
});
