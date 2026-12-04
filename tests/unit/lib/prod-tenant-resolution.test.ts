import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * In production, `{slug}.localhost` Host parsing and DEV_TENANT_SLUG must
 * have no effect on tenant resolution.
 */

const queryFn = vi.fn();
vi.mock("@/lib/db", () => ({
  default: {
    query: (...args: unknown[]) => queryFn(...args),
  },
}));

const headersMock = vi.fn();
vi.mock("next/headers", () => ({
  headers: () => headersMock(),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  queryFn.mockReset();
  headersMock.mockReset();
  vi.resetModules();
});

describe("production tenant resolution", () => {
  it("slugFromHost ignores {slug}.localhost when NODE_ENV=production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { slugFromHost } = await import("@/lib/main-site");
    expect(slugFromHost("lona.localhost")).toBeNull();
    expect(slugFromHost("lona.localhost:3000")).toBeNull();
  });

  it("slugFromHost still parses {slug}.localhost outside production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { slugFromHost } = await import("@/lib/main-site");
    expect(slugFromHost("lona.localhost:3000")).toBe("lona");
  });

  it("getPublicTenant ignores DEV_TENANT_SLUG when NODE_ENV=production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEV_TENANT_SLUG", "lona");
    headersMock.mockResolvedValue({
      get: (name: string) =>
        name === "host" || name === "x-forwarded-host" ? "localhost:3000" : null,
    });
    queryFn.mockResolvedValue({ rows: [] });

    const { getPublicTenant } = await import("@/lib/auth/get-public-tenant");
    const tenant = await getPublicTenant();
    expect(tenant).toBeNull();
    expect(queryFn).not.toHaveBeenCalled();
  });

  it("getPublicTenant ignores {slug}.localhost Host when NODE_ENV=production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEV_TENANT_SLUG", "lona");
    headersMock.mockResolvedValue({
      get: (name: string) =>
        name === "host" || name === "x-forwarded-host"
          ? "lona.localhost:3000"
          : null,
    });
    queryFn.mockResolvedValue({
      rows: [{ id: "t1", slug: "lona", name: "lona" }],
    });

    const { getPublicTenant } = await import("@/lib/auth/get-public-tenant");
    const tenant = await getPublicTenant();
    expect(tenant).toBeNull();
    expect(queryFn).not.toHaveBeenCalled();
  });
});
