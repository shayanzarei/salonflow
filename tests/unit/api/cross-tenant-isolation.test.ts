/**
 * Cross-tenant isolation: owner A must not mutate owner B's rows.
 * Handlers are exercised with mocked requireOwnerTenant + pool.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const TENANT_A = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  slug: "tenant-a",
  name: "Salon A",
  iana_timezone: "Europe/Amsterdam",
} as const;

const ID_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const queryFn = vi.fn();
vi.mock("@/lib/db", () => ({
  default: {
    query: (...args: unknown[]) => queryFn(...args),
  },
}));

vi.mock("@/lib/auth/require-owner-tenant", () => ({
  requireOwnerTenant: vi.fn(async () => ({
    session: {
      tenantId: TENANT_A.id,
      isStaff: false,
      isAdmin: false,
      slug: TENANT_A.slug,
      staffId: null,
    },
    tenant: TENANT_A,
  })),
}));

vi.mock("@/lib/emails/send", () => ({
  sendEmail: vi.fn(async () => undefined),
}));

vi.mock("@/lib/notifications", () => ({
  createNotification: vi.fn(async () => undefined),
}));

vi.mock("@/lib/conflict-check", () => ({
  findConflictingBooking: vi.fn(async () => null),
  isExclusionViolation: vi.fn(() => false),
}));

import { POST as updateBooking } from "@/app/api/bookings/update/route";
import { POST as updateStatus } from "@/app/api/bookings/update-status/route";
import { POST as deleteBooking } from "@/app/api/bookings/delete/route";
import { POST as updateStaff } from "@/app/api/staff/update/route";
import { PATCH as patchService } from "@/app/api/services/[id]/route";

function formRequest(path: string, fields: Record<string, string>): NextRequest {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return new NextRequest(`http://localhost${path}`, {
    method: "POST",
    body: fd,
  });
}

beforeEach(() => {
  queryFn.mockReset();
});

describe("cross-tenant isolation (owner A → owner B ids)", () => {
  it("POST /api/bookings/update → 404 when booking is not in tenant A", async () => {
    // prev booking lookup scoped to tenant A returns nothing
    queryFn.mockResolvedValueOnce({ rows: [], rowCount: 0 });

    const res = await updateBooking(
      formRequest("/api/bookings/update", {
        booking_id: ID_B,
        service_id: ID_B,
        staff_id: ID_B,
        date: "2026-06-15",
        time: "10:00",
        status: "confirmed",
      })
    );
    expect(res.status).toBe(404);
    expect(queryFn).toHaveBeenCalled();
    const sql = String(queryFn.mock.calls[0][0]);
    expect(sql).toMatch(/tenant_id/i);
    expect(queryFn.mock.calls[0][1]).toEqual(
      expect.arrayContaining([ID_B, TENANT_A.id])
    );
  });

  it("POST /api/bookings/update-status → 404 and no email side effects", async () => {
    queryFn.mockResolvedValueOnce({ rows: [], rowCount: 0 });

    const res = await updateStatus(
      formRequest("/api/bookings/update-status", {
        booking_id: ID_B,
        status: "cancelled",
      })
    );
    expect(res.status).toBe(404);
    expect(queryFn).toHaveBeenCalledTimes(1);
    expect(queryFn.mock.calls[0][1]).toEqual([
      "cancelled",
      ID_B,
      TENANT_A.id,
    ]);
  });

  it("POST /api/bookings/delete → 404 when booking is foreign", async () => {
    queryFn.mockResolvedValueOnce({ rows: [], rowCount: 0 });

    const res = await deleteBooking(
      formRequest("/api/bookings/delete", { booking_id: ID_B })
    );
    expect(res.status).toBe(404);
    expect(queryFn.mock.calls[0][1]).toEqual([ID_B, TENANT_A.id]);
  });

  it("POST /api/staff/update → 404 when staff is foreign", async () => {
    queryFn.mockResolvedValueOnce({ rows: [], rowCount: 0 });

    const res = await updateStaff(
      formRequest("/api/staff/update", {
        staff_id: ID_B,
        name: "Hacked",
        role: "Stylist",
        email: "x@y.com",
        phone: "",
        avatar_url: "",
        avatar_color: "",
        bio: "",
      })
    );
    expect(res.status).toBe(404);
    const params = queryFn.mock.calls[0][1] as unknown[];
    expect(params[params.length - 2]).toBe(ID_B);
    expect(params[params.length - 1]).toBe(TENANT_A.id);
  });

  it("PATCH /api/services/[id] → 404 when service is foreign", async () => {
    queryFn.mockResolvedValueOnce({ rows: [], rowCount: 0 });

    const req = new NextRequest(`http://localhost/api/services/${ID_B}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Hacked" }),
    });
    const res = await patchService(req, {
      params: Promise.resolve({ id: ID_B }),
    });
    expect(res.status).toBe(404);
    expect(queryFn.mock.calls[0][1]).toEqual([ID_B, TENANT_A.id]);
  });
});
