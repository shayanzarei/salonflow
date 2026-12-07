import { readFileSync } from "node:fs";
import path from "node:path";

type E2eRuntime = {
  databaseUrl?: string;
  baseUrl?: string;
  tenantSlug?: string;
};

function readRuntime(): E2eRuntime {
  try {
    const raw = readFileSync(path.join(process.cwd(), "tmp", "e2e.json"), "utf8");
    return JSON.parse(raw) as E2eRuntime;
  } catch {
    return {};
  }
}

export function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing ${name}. Fill it in .env.local (see .env.example).`);
  }
  return value;
}

export function e2eDatabaseUrl(): string {
  const fromEnv = process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL;
  const fromFile = readRuntime().databaseUrl;
  const url = (fromEnv && fromEnv.includes("salonflow_e2e") ? fromEnv : null) ?? fromFile ?? fromEnv;
  if (!url) throw new Error("E2E database URL missing — run global setup");
  const host = new URL(url).hostname;
  if (host !== "localhost" && host !== "127.0.0.1") {
    throw new Error(`Refusing non-localhost DB host: ${host}`);
  }
  return url;
}

export function baseUrl(): string {
  const runtime = readRuntime();
  return (process.env.E2E_BASE_URL ?? runtime.baseUrl ?? "http://localhost:3000").replace(
    /\/$/,
    ""
  );
}

/** Seeded tenant origin only — never production hosts. */
export function tenantOrigin(): string {
  const slug = requireEnv("SEED_TENANT_SLUG").toLowerCase();
  if (slug === "lona") {
    throw new Error("Refusing to target SEED_TENANT_SLUG=lona in e2e");
  }
  const base = new URL(baseUrl());
  if (!["localhost", "127.0.0.1"].includes(base.hostname)) {
    throw new Error(`E2E base host must be localhost, got ${base.hostname}`);
  }
  return `${base.protocol}//${slug}.localhost${base.port ? `:${base.port}` : ""}`;
}

export function outboxDir(): string {
  return path.join(process.cwd(), "tmp", "outbox");
}

export const seed = {
  ownerEmail: () => requireEnv("SEED_OWNER_EMAIL"),
  ownerPassword: () => requireEnv("SEED_OWNER_PASSWORD"),
  staffEmail: () => requireEnv("SEED_STAFF_EMAIL"),
  staffPassword: () => requireEnv("SEED_STAFF_PASSWORD"),
  adminEmail: () => requireEnv("SEED_ADMIN_EMAIL"),
  adminPassword: () => requireEnv("SEED_ADMIN_PASSWORD"),
  tenantSlug: () => {
    const slug = requireEnv("SEED_TENANT_SLUG").toLowerCase();
    if (slug === "lona") throw new Error("SEED_TENANT_SLUG must not be lona");
    return slug;
  },
  tenantName: () => requireEnv("SEED_TENANT_NAME"),
};

export const SALON_ZONE = "Europe/Amsterdam";
