/**
 * BW-17: POST /api/bookings accepts a 09:15 start when the salon interval is
 * 15 minutes and rejects it (400) when the interval is 60.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const queryFn = vi.hoisted(() => vi.fn());

vi.mock("@/lib/db", () => ({
  default: {
    query: (...args: unknown[]) => queryFn(...args),
    connect: async () => ({
      query: (...args: unknown[]) => queryFn(...args),
      release: () => undefined,
    }),
  },
}));

vi.mock("@/lib/auth/get-public-tenant", () => ({
  getPublicTenant: vi.fn(async () => ({
    id: "tenant-1",
    name: "Studio",
    slug: "studio-test-almere",
    iana_timezone: "Europe/Amsterdam",
    website_status: "published",
    tenant_status: "trial",
    trial_ends_at: "2028-01-01T00:00:00.000Z",
    primary_color: "#111111",
    address: "Almere",
  })),
}));

vi.mock("@/lib/emails/send", () => ({ sendEmail: vi.fn(async () => undefined) }));
vi.mock("@/lib/notifications", () => ({
  createNotification: vi.fn(async () => undefined),
}));

import { POST } from "@/app/api/bookings/route";

const START = "2027-06-14T07:15:00.000Z"; // Monday 09:15 CEST

function request() {
  const body = new FormData();
  body.set("service_id", "svc-1");
  body.set("staff_id", "staff-1");
  body.set("booked_at", START);
  body.set("client_name", "Ada");
  body.set("client_email", "ada@example.com");
  body.set("tenant_id", "tenant-1");
  return new NextRequest("http://studio-test-almere.localhost:3000/api/bookings", {
    method: "POST",
    body,
    headers: { accept: "application/json" },
  });
}

function scriptBooking(interval: number | null, insert: boolean) {
  const responses = [
    { rows: [{ owner_email: null, owner_first_name: null }] },
    {
      rows: [
        {
          id: "svc-1",
          name: "Massage",
          price: "40",
          duration_mins: 60,
          buffer_after_mins: 0,
        },
      ],
    },
    { rows: [{ id: "staff-1", name: "Sam", email: null }] },
    { rows: [{ allowed: true }] },
    { rows: [] },
    {
      rows: [
        {
          iana_timezone: "Europe/Amsterdam",
          slot_interval_mins: interval,
        },
      ],
    },
    { rows: [{ duration_mins: 60, buffer_after_mins: 0 }] },
    { rows: [{}] },
    {
      rows: [{ start_time: "09:00:00", end_time: "17:00:00", is_working: true }],
    },
    {
      rows: [{ start_time: "09:00:00", end_time: "17:00:00", is_working: true }],
    },
    { rows: [] },
  ];
  if (!insert) {
    responses.push({ rows: [] });
  } else {
    responses.push(
      { rows: [] },
      { rows: [] },
      {
        rows: [
          {
            id: "client-1",
            tenant_id: "tenant-1",
            name: "Ada",
            email: "ada@example.com",
            phone: null,
          },
        ],
      },
      { rows: [{ id: "booking-1", cancellation_token: "tok" }] },
      { rows: [] }
    );
  }
  let i = 0;
  queryFn.mockImplementation(async () => {
    const next = responses[i];
    i += 1;
    if (!next) throw new Error(`unexpected query #${i}`);
    return next;
  });
}

describe("POST /api/bookings slot interval", () => {
  beforeEach(() => {
    queryFn.mockReset();
  });

  it("accepts 09:15 when the salon interval is 15 minutes", async () => {
    scriptBooking(15, true);
    const res = await POST(request());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { id?: string };
    expect(body.id).toBe("booking-1");
  });

  it("rejects 09:15 with 400 when the salon interval is 60 minutes", async () => {
    scriptBooking(60, false);
    const res = await POST(request());
    expect(res.status).toBe(400);
  });
});
