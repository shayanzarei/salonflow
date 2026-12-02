import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../../..");
const API_ROOT = path.join(ROOT, "app/api");
const INVENTORY = path.join(ROOT, "docs/audit/ROUTE-INVENTORY.md");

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

describe("API route inventory coverage", () => {
  it("every app/api/**/route.ts appears in ROUTE-INVENTORY.md", () => {
    const inventory = readFileSync(INVENTORY, "utf8");
    const files = listRouteFiles(API_ROOT);
    expect(files.length).toBeGreaterThan(50);

    const missing: string[] = [];
    for (const file of files) {
      const apiPath = routeToApiPath(file);
      // Inventory uses backtick-wrapped paths like `/api/foo`
      if (!inventory.includes(`\`${apiPath}\``)) {
        missing.push(apiPath);
      }
    }
    expect(missing).toEqual([]);
  });

  it("deleted routes are gone from the filesystem", () => {
    expect(PathExists(path.join(API_ROOT, "tenants", "route.ts"))).toBe(false);
    expect(
      PathExists(path.join(API_ROOT, "debug", "availability", "route.ts"))
    ).toBe(false);
  });
});

function PathExists(p: string): boolean {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}
