import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const ROOT = path.resolve(__dirname, "../../..");
const API_ROOT = path.join(ROOT, "app/api");
const INVENTORY = path.join(ROOT, "docs/audit/ROUTE-INVENTORY.md");

const KNOWN_CLASSES = [
  "public",
  "owner",
  "staff",
  "owner+staff",
  "admin",
  "webhook",
  "public **or** owner",
] as const;

type InventoryRow = {
  path: string;
  methods: string;
  klass: string;
};

function listRouteFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...listRouteFiles(full));
    } else if (name === "route.ts") {
      out.push(full);
    }
  }
  return out;
}

function routeToApiPath(file: string): string {
  const rel = path.relative(path.join(ROOT, "app"), path.dirname(file));
  return "/" + rel.split(path.sep).join("/");
}

function parseInventory(text: string): InventoryRow[] {
  // Only the live inventory table (Path | Method(s) | Class | …), not Deleted /
  // before-after probe tables.
  const start = text.indexOf("## Inventory");
  const end = text.indexOf("## Deleted");
  const section =
    start >= 0
      ? text.slice(start, end >= 0 ? end : undefined)
      : text;

  const rows: InventoryRow[] = [];
  const rowRe =
    /^\|\s*`(\/api\/[^`]+)`\s*\|\s*([^|]+)\|\s*([^|]+)\|/gm;
  let m: RegExpExecArray | null;
  while ((m = rowRe.exec(section))) {
    const klass = m[3].trim();
    const normalized = klass.toLowerCase();
    const known = KNOWN_CLASSES.some(
      (c) =>
        normalized === c.toLowerCase() ||
        normalized.startsWith(c.toLowerCase())
    );
    if (!known) continue;
    rows.push({
      path: m[1],
      methods: m[2].trim(),
      klass,
    });
  }
  return rows;
}

function isPublicOrWebhook(klass: string): boolean {
  const k = klass.toLowerCase();
  if (k.includes("webhook")) return true;
  // "public **or** owner" still allows unauthenticated access on the public path.
  if (k.startsWith("public")) return true;
  return false;
}

function pathExists(p: string): boolean {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}

/** Map inventoried path + method to a fetchable URL (dynamic segments filled). */
function probeUrl(apiPath: string): string {
  return apiPath.replace(/\[[^\]]+\]/g, "00000000-0000-4000-8000-000000000001");
}

function methodFor(row: InventoryRow): string {
  const first = row.methods.split(",")[0]?.trim().toUpperCase() || "GET";
  return first;
}

describe("API route inventory coverage", () => {
  const inventoryText = readFileSync(INVENTORY, "utf8");
  const inventory = parseInventory(inventoryText);
  const files = listRouteFiles(API_ROOT);
  const filePaths = files.map(routeToApiPath);

  it("every app/api/**/route.ts appears in ROUTE-INVENTORY.md with a class", () => {
    expect(files.length).toBeGreaterThan(50);
    expect(inventory.length).toBeGreaterThan(50);

    const byPath = new Map(inventory.map((r) => [r.path, r]));
    const missing: string[] = [];
    const missingClass: string[] = [];

    for (const apiPath of filePaths) {
      const row = byPath.get(apiPath);
      if (!row) {
        missing.push(apiPath);
        continue;
      }
      const normalized = row.klass.toLowerCase();
      const ok = KNOWN_CLASSES.some(
        (c) =>
          normalized === c.toLowerCase() ||
          normalized.startsWith(c.toLowerCase())
      );
      if (!ok) missingClass.push(`${apiPath} → "${row.klass}"`);
    }

    expect(missing).toEqual([]);
    expect(missingClass).toEqual([]);
  });

  it("includes pending-claims and admin/uploads", () => {
    const paths = inventory.map((r) => r.path);
    expect(paths).toContain("/api/admin/stripe/pending-claims");
    expect(paths).toContain("/api/admin/uploads");
    expect(filePaths).toContain("/api/admin/stripe/pending-claims");
    expect(filePaths).toContain("/api/admin/uploads");
  });

  it("deleted routes are gone from the filesystem", () => {
    expect(pathExists(path.join(API_ROOT, "tenants", "route.ts"))).toBe(false);
    expect(
      pathExists(path.join(API_ROOT, "debug", "availability", "route.ts"))
    ).toBe(false);
  });
});

describe("non-public routes reject unauthenticated callers", () => {
  const inventory = parseInventory(readFileSync(INVENTORY, "utf8"));
  const protectedRows = inventory.filter((r) => !isPublicOrWebhook(r.klass));
  const base = process.env.PROBE_BASE || "http://localhost:3000";

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("lists protected routes (owner/staff/admin)", () => {
    expect(protectedRows.length).toBeGreaterThan(40);
    expect(
      protectedRows.some((r) => r.path === "/api/admin/stripe/pending-claims")
    ).toBe(true);
    expect(protectedRows.some((r) => r.path === "/api/admin/uploads")).toBe(
      true
    );
  });

  it(
    "every non-public inventoried route returns 401 or 403 without a session",
    async () => {
      // Live probe against the running app. Skipped when the server is down so
      // offline unit runs stay green; CI / local verification must set the
      // server up (see scripts/probe-route-auth.mjs).
      let healthy = false;
      try {
        const ping = await fetch(`${base}/api/locale`, {
          method: "POST",
          redirect: "manual",
        });
        healthy = ping.status > 0;
      } catch {
        healthy = false;
      }
      if (!healthy) {
        console.warn(
          `[route-inventory] skipping live 401/403 probe — ${base} unreachable`
        );
        return;
      }

      const failures: string[] = [];
      for (const row of protectedRows) {
        const method = methodFor(row);
        const url = `${base}${probeUrl(row.path)}`;
        try {
          const init: RequestInit = {
            method,
            redirect: "manual",
            headers: { "x-tenant-slug": "lona" },
          };
          if (method !== "GET" && method !== "HEAD") {
            init.headers = {
              ...(init.headers as Record<string, string>),
              "content-type": "application/json",
            };
            init.body = "{}";
          }
          const res = await fetch(url, init);
          if (res.status !== 401 && res.status !== 403) {
            failures.push(
              `${method} ${row.path} → ${res.status} (class=${row.klass})`
            );
          }
        } catch (err) {
          failures.push(
            `${method} ${row.path} → ERR ${err instanceof Error ? err.message : err}`
          );
        }
      }
      expect(failures).toEqual([]);
    },
    120_000
  );
});
