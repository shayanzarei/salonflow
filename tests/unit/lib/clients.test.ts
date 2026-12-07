import { readFileSync } from "node:fs";
import path from "node:path";
import { planClientBackfill, type BackfillBooking } from "@/lib/client-backfill";
import { findOrCreateClient } from "@/lib/clients";
import { canReadClient, noteWriteAccess } from "@/lib/client-notes";
import type { Pool } from "pg";
import { describe, expect, it } from "vitest";

type Call = { sql: string; params: unknown[] };

function fakeDb(rowsFor: (sql: string, params: unknown[]) => Record<string, unknown>[]) {
  const calls: Call[] = [];
  const db = {
    calls,
    async query(sql: string, params: unknown[] = []) {
      calls.push({ sql, params });
      return { rows: rowsFor(sql, params) };
    },
  };
  return db as typeof db & Pool;
}

describe("findOrCreateClient", () => {
  it("matches email regardless of case and does not insert", async () => {
    const db = fakeDb((sql) =>
      sql.includes("lower(email)") ? [{ id: "c1", tenant_id: "t", name: "Anna", email: "anna@example.com", phone: null }] : []
    );
    const client = await findOrCreateClient(db, "t", {
      name: "Anna",
      email: " ANNA@Example.com ",
      phone: null,
    });
    expect(client.id).toBe("c1");
    expect(db.calls).toHaveLength(1);
    expect(db.calls[0].params[1]).toBe("ANNA@Example.com");
  });

  it("matches a normalized phone when there is no email", async () => {
    const db = fakeDb((sql) =>
      sql.includes("phone = $2")
        ? [{ id: "c2", tenant_id: "t", name: "Bo", email: null, phone: "+31612345678" }]
        : []
    );
    const client = await findOrCreateClient(db, "t", {
      name: "Bo",
      email: "  ",
      phone: "00 31 6 12345678",
    });
    expect(client.id).toBe("c2");
    expect(db.calls[0].params[1]).toBe("+31612345678");
    expect(db.calls.some((call) => call.sql.includes("INSERT"))).toBe(false);
  });

  it("creates a client when there is neither email nor phone", async () => {
    const db = fakeDb((sql) =>
      sql.includes("INSERT")
        ? [{ id: "c3", tenant_id: "t", name: "Walk-in", email: null, phone: null }]
        : []
    );
    const client = await findOrCreateClient(db, "t", {
      name: "Walk-in",
      email: null,
      phone: null,
    });
    expect(client.id).toBe("c3");
    expect(db.calls).toHaveLength(1);
    expect(db.calls[0].sql).toContain("INSERT INTO clients");
  });
});

describe("client backfill", () => {
  const bookings: BackfillBooking[] = [
    { id: "b1", tenantId: "t", name: "Old", email: "AnnA@x.com", phone: "111", at: "2026-01-01T00:00:00Z" },
    { id: "b2", tenantId: "t", name: "New", email: "anna@x.com", phone: "+31600000000", at: "2026-06-01T00:00:00Z" },
    { id: "b3", tenantId: "t", name: "Phone A", email: null, phone: "+31 6 11111111", at: "2026-02-01T00:00:00Z" },
    { id: "b4", tenantId: "t", name: "Phone B", email: null, phone: "0031611111111", at: "2026-03-01T00:00:00Z" },
    { id: "b5", tenantId: "t", name: "No contact", email: null, phone: null, at: "2026-04-01T00:00:00Z" },
    { id: "b6", tenantId: "t", name: "Also none", email: "", phone: "", at: "2026-04-02T00:00:00Z" },
  ];

  it("groups by email, then phone, then one client per booking, with the latest name winning", () => {
    const plan = planClientBackfill(bookings);
    const email = plan.find((client) => client.email?.toLowerCase() === "anna@x.com");
    expect(email?.name).toBe("New");
    expect(email?.bookingIds.sort()).toEqual(["b1", "b2"]);
    const phone = plan.find((client) => client.phone === "+31611111111");
    expect(phone?.name).toBe("Phone B");
    expect(phone?.bookingIds.sort()).toEqual(["b3", "b4"]);
    expect(plan.filter((client) => client.key.includes("|lone|"))).toHaveLength(2);
  });

  it("is idempotent: bookings already linked produce no new clients", () => {
    const plan = planClientBackfill(bookings);
    const linked = new Set(plan.flatMap((client) => client.bookingIds));
    const second = planClientBackfill(bookings.filter((booking) => !linked.has(booking.id)));
    expect(second).toEqual([]);
  });

  it("the migration guards every insert and link so a re-run cannot duplicate", () => {
    const sql = readFileSync(
      path.join(process.cwd(), "db/migrations/public/024_clients_and_notes.sql"),
      "utf8"
    );
    expect(sql).toContain("NOT EXISTS");
    expect(sql).toContain("b.client_id IS NULL");
    expect(sql).toContain("clients_tenant_email_active_uidx");
  });
});

describe("note permissions", () => {
  it("lets the owner read a client and blocks a staff member with no shared booking", async () => {
    const clientId = "11111111-1111-4111-8111-111111111111";
    const owner = fakeDb(() => [{ id: clientId }]);
    expect(
      await canReadClient(owner, { tenantId: "t", staffId: null }, clientId)
    ).toBe(true);

    let step = 0;
    const staff = fakeDb(() => {
      step += 1;
      return step === 1 ? [{ id: clientId }] : [];
    });
    expect(
      await canReadClient(staff, { tenantId: "t", staffId: "staff-1" }, clientId)
    ).toBe(false);
  });

  it("lets staff change only their own notes", async () => {
    const own = fakeDb(() => [{ author_staff_id: "staff-1" }]);
    expect(
      await noteWriteAccess(own, { tenantId: "t", staffId: "staff-1" }, "11111111-1111-4111-8111-111111111111")
    ).toBe("ok");

    const other = fakeDb(() => [{ author_staff_id: "staff-2" }]);
    expect(
      await noteWriteAccess(other, { tenantId: "t", staffId: "staff-1" }, "11111111-1111-4111-8111-111111111111")
    ).toBe("forbidden");

    const missing = fakeDb(() => []);
    expect(
      await noteWriteAccess(missing, { tenantId: "t", staffId: null }, "11111111-1111-4111-8111-111111111111")
    ).toBe("missing");
  });
});
