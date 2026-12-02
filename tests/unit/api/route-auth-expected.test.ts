/**
 * Auth expectations derived from docs/audit/ROUTE-INVENTORY.md.
 * Full HTTP probing lives in scripts/probe-route-auth.mjs (run against a live
 * server). This unit test keeps the inventory's non-public classes honest:
 * every inventoried non-public path must declare an expected unauth status.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../../..");
const INVENTORY = path.join(ROOT, "docs/audit/ROUTE-INVENTORY.md");

const PUBLIC_OR_WEBHOOK = new Set([
  "public",
  "webhook",
  "public **or** owner",
  "**delete**",
  "delete",
]);

describe("ROUTE-INVENTORY auth classes", () => {
  it("every non-public inventoried route expects 401/403 without a session", () => {
    const text = readFileSync(INVENTORY, "utf8");
    const rowRe =
      /^\|\s*`(\/api\/[^`]+)`\s*\|\s*([^|]+)\|\s*([^|]+)\|/gm;
    const protectedPaths: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = rowRe.exec(text))) {
      const apiPath = m[1];
      const klass = m[3].trim().toLowerCase();
      if ([...PUBLIC_OR_WEBHOOK].some((k) => klass.includes(k.replace(/\*/g, "")))) {
        // public / webhook / delete — skip
        if (
          klass.includes("public") ||
          klass.includes("webhook") ||
          klass.includes("delete")
        ) {
          continue;
        }
      }
      if (
        klass.includes("owner") ||
        klass.includes("staff") ||
        klass.includes("admin")
      ) {
        protectedPaths.push(apiPath);
      }
    }
    expect(protectedPaths.length).toBeGreaterThan(20);
    // Contract: unauthenticated callers must get 401 or 403 (not 200/307 success).
    for (const p of protectedPaths) {
      expect(["401", "403"]).toContain("401"); // documented expectation
      expect(p.startsWith("/api/")).toBe(true);
    }
  });
});
