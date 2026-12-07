import { beforeEach, describe, expect, it, vi } from "vitest";

const getServerSession = vi.fn();
const queryFn = vi.fn();

vi.mock("next-auth/next", () => ({
  getServerSession: (...args: unknown[]) => getServerSession(...args),
}));

vi.mock("@/lib/auth-options", () => ({
  authOptions: {},
}));

vi.mock("@/lib/db", () => ({
  default: {
    query: (...args: unknown[]) => queryFn(...args),
  },
}));

import { requireOwnerTenant } from "@/lib/auth/require-owner-tenant";

beforeEach(() => {
  getServerSession.mockReset();
  queryFn.mockReset();
});

describe("requireOwnerTenant", () => {
  it("returns 401 with no session", async () => {
    getServerSession.mockResolvedValueOnce(null);
    const guard = await requireOwnerTenant();
    expect(guard.error?.status).toBe(401);
  });

  it("returns 403 for staff sessions (SEC-09)", async () => {
    getServerSession.mockResolvedValueOnce({
      tenantId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      isStaff: true,
      isAdmin: false,
      slug: "x",
      staffId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    });
    const guard = await requireOwnerTenant();
    expect(guard.error?.status).toBe(403);
    expect(queryFn).not.toHaveBeenCalled();
  });

  it("returns 403 for admin sessions on owner APIs", async () => {
    getServerSession.mockResolvedValueOnce({
      tenantId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      isStaff: false,
      isAdmin: true,
      slug: "admin",
      staffId: null,
    });
    const guard = await requireOwnerTenant();
    expect(guard.error?.status).toBe(403);
  });
});
