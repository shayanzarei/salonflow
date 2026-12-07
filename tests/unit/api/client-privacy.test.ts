import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  session: {
    tenantId: "tenant-a",
    isStaff: false,
    staffId: null as string | null,
  },
  queries: [] as string[],
}));

vi.mock("next-auth", () => ({
  getServerSession: async () => state.session,
}));

vi.mock("@/lib/db", () => ({
  default: {
    query: async (sql: string) => {
      state.queries.push(sql);
      if (sql.includes("SELECT id FROM clients") && state.session.tenantId === "tenant-a") {
        return { rows: [{ id: "11111111-1111-4111-8111-111111111111" }] };
      }
      if (sql.includes("author_staff_id")) {
        return { rows: [{ author_staff_id: "staff-2" }] };
      }
      return { rows: [] };
    },
    connect: async () => ({
      query: async (sql: string) => {
        state.queries.push(sql);
        return { rows: [] };
      },
      release() {},
    }),
  },
}));

import { GET } from "@/app/api/client-notes/route";
import { PATCH } from "@/app/api/client-notes/[id]/route";
import { POST as deleteClient } from "@/app/api/clients/[id]/delete/route";

const CLIENT = "11111111-1111-4111-8111-111111111111";

describe("client privacy routes", () => {
  beforeEach(() => {
    state.queries = [];
    state.session = { tenantId: "tenant-a", isStaff: false, staffId: null };
  });

  it("returns 404 when tenant A asks for a client the query cannot see", async () => {
    state.session.tenantId = "tenant-b";
    const res = await GET(
      new NextRequest(`http://localhost/api/client-notes?clientId=${CLIENT}`)
    );
    expect(res.status).toBe(404);
  });

  it("returns 403 when staff edit someone else's note", async () => {
    state.session = { tenantId: "tenant-a", isStaff: true, staffId: "staff-1" };
    const res = await PATCH(
      new NextRequest("http://localhost/api/client-notes/" + CLIENT, {
        method: "PATCH",
        body: JSON.stringify({ body: "changed" }),
        headers: { "content-type": "application/json" },
      }),
      { params: Promise.resolve({ id: CLIENT }) }
    );
    expect(res.status).toBe(403);
  });

  it("clears contact data and deletes notes", async () => {
    const res = await deleteClient(new Request("http://localhost"), {
      params: Promise.resolve({ id: CLIENT }),
    });
    expect(res.status).toBe(200);
    const sql = state.queries.join("\n");
    expect(sql).toContain("DELETE FROM client_notes");
    expect(sql).toContain("Deleted client");
    expect(sql).toContain("client_email = NULL");
    expect(sql).toContain("client_phone = NULL");
    expect(sql).toContain("deleted_at = now()");
    expect(sql).toContain("name = ''");
  });
});
