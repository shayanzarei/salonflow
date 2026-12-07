import path from "node:path";

export function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Missing ${name}. Copy .env.example → .env.local and run npm run seed.`
    );
  }
  return value;
}

export function baseUrl(): string {
  return (process.env.E2E_BASE_URL ?? "http://localhost:3000").replace(
    /\/$/,
    ""
  );
}

/** Public booking site for the seeded tenant (subdomain Host resolution). */
export function tenantOrigin(): string {
  const slug = requireEnv("SEED_TENANT_SLUG").toLowerCase();
  const base = new URL(baseUrl());
  // *.localhost resolves to loopback in Chromium / modern browsers.
  return `${base.protocol}//${slug}.localhost${base.port ? `:${base.port}` : ""}`;
}

export function outboxDir(): string {
  return path.join(process.cwd(), "tmp", "outbox");
}

export function screenshotDir(): string {
  return path.join(process.cwd(), "tmp", "e2e-screenshots");
}

export const seed = {
  ownerEmail: () => requireEnv("SEED_OWNER_EMAIL"),
  ownerPassword: () => requireEnv("SEED_OWNER_PASSWORD"),
  staffEmail: () => requireEnv("SEED_STAFF_EMAIL"),
  staffPassword: () => requireEnv("SEED_STAFF_PASSWORD"),
  tenantSlug: () => requireEnv("SEED_TENANT_SLUG").toLowerCase(),
  tenantName: () => requireEnv("SEED_TENANT_NAME"),
};
