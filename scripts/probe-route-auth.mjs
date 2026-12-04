#!/usr/bin/env node
/**
 * Live curl-style probes for SEC-01..09. Run with the Next dev server up:
 *   node scripts/probe-route-auth.mjs
 */
const BASE = process.env.PROBE_BASE || "http://localhost:3000";

const probes = [
  { name: "GET /api/tenants", method: "GET", path: "/api/tenants", headers: { "x-tenant-slug": "x" } },
  { name: "GET /api/clients/search", method: "GET", path: "/api/clients/search?q=a", headers: { "x-tenant-slug": "x" } },
  { name: "GET /api/reports/revenue", method: "GET", path: "/api/reports/revenue", headers: { "x-tenant-slug": "x" } },
  { name: "POST /api/stripe/portal", method: "POST", path: "/api/stripe/portal", headers: { "x-tenant-slug": "x" } },
  {
    name: "POST /api/bookings/manual",
    method: "POST",
    path: "/api/bookings/manual",
    body: (() => {
      const fd = new FormData();
      fd.set("tenant_id", "x");
      fd.set("client_phone", "bad");
      return fd;
    })(),
  },
  {
    name: "POST /api/admin/tenants/lifecycle",
    method: "POST",
    path: "/api/admin/tenants/lifecycle",
    body: (() => {
      const fd = new FormData();
      fd.set("tenant_id", "00000000-0000-0000-0000-000000000001");
      fd.set("tenant_status", "active");
      return fd;
    })(),
  },
  {
    name: "POST /api/admin/tenants/access",
    method: "POST",
    path: "/api/admin/tenants/access",
    body: (() => {
      const fd = new FormData();
      fd.set("tenant_id", "00000000-0000-0000-0000-000000000001");
      fd.set("owner_email", "x@y.com");
      return fd;
    })(),
  },
  {
    name: "DELETE /api/settings/account",
    method: "DELETE",
    path: "/api/settings/account",
    headers: { "content-type": "application/json", "x-tenant-slug": "x" },
    body: JSON.stringify({ confirm: "x" }),
  },
  { name: "GET /api/admin/stripe/pending-claims", method: "GET", path: "/api/admin/stripe/pending-claims" },
  { name: "GET /api/billing/claims", method: "GET", path: "/api/billing/claims" },
  { name: "GET /api/debug/availability", method: "GET", path: "/api/debug/availability" },
];

for (const p of probes) {
  try {
    const res = await fetch(`${BASE}${p.path}`, {
      method: p.method,
      headers: p.headers,
      body: p.body,
      redirect: "manual",
    });
    console.log(`${res.status}\t${p.name}`);
  } catch (e) {
    console.log(`ERR\t${p.name}\t${e.message}`);
  }
}
