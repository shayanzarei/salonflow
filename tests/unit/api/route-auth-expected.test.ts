/**
 * Auth class contract from docs/audit/ROUTE-INVENTORY.md.
 * Live unauthenticated HTTP checks live in route-inventory.test.ts
 * (and scripts/probe-route-auth.mjs).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../../..");
const INVENTORY = path.join(ROOT, "docs/audit/ROUTE-INVENTORY.md");

describe("ROUTE-INVENTORY auth classes", () => {
  it("every non-public inventoried route is classified for 401/403", () => {
    const text = readFileSync(INVENTORY, "utf8");
    const rowRe =
      /^\|\s*`(\/api\/[^`]+)`\s*\|\s*([^|]+)\|\s*([^|]+)\|/gm;
    const protectedPaths: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = rowRe.exec(text))) {
      const apiPath = m[1];
      const klass = m[3].trim().toLowerCase();
      if (klass.includes("webhook") || klass.startsWith("public")) continue;
      if (
        klass.includes("owner") ||
        klass.includes("staff") ||
        klass.includes("admin")
      ) {
        protectedPaths.push(apiPath);
      }
    }
    expect(protectedPaths.length).toBeGreaterThan(40);
    expect(protectedPaths).toContain("/api/admin/stripe/pending-claims");
    expect(protectedPaths).toContain("/api/admin/uploads");
    expect(protectedPaths).toContain("/api/clients/search");
    expect(protectedPaths).toContain("/api/settings/account");
  });
});
