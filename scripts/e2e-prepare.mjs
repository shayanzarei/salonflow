#!/usr/bin/env node
/**
 * Prepare salonflow_e2e DB + seed before Playwright's webServer boots.
 * (Playwright starts webServer before globalSetup, so setup cannot live only there.)
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pg from "pg";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(root, ".env.local") });

function requireEnv(name) {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing ${name} for e2e prepare`);
  return v;
}

function assertLocalUrl(url, label) {
  const host = new URL(url).hostname;
  if (host !== "localhost" && host !== "127.0.0.1") {
    throw new Error(`${label} must be localhost, got ${host}`);
  }
}

async function ensureDatabase(adminUrl, dbName) {
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  try {
    const { rows } = await client.query(
      `SELECT 1 FROM pg_database WHERE datname = $1`,
      [dbName]
    );
    if (rows.length === 0) {
      await client.query(`CREATE DATABASE ${dbName}`);
    }
  } finally {
    await client.end();
  }
}

function run(cmd, args, env) {
  execFileSync(cmd, args, { stdio: "inherit", env, cwd: root });
}

const slug = requireEnv("SEED_TENANT_SLUG").toLowerCase();
if (slug === "lona") {
  throw new Error("Refusing e2e: SEED_TENANT_SLUG=lona");
}

const baseUrl = process.env.DATABASE_URL;
if (!baseUrl) throw new Error("DATABASE_URL unset in .env.local");
assertLocalUrl(baseUrl, "DATABASE_URL");

const e2eDbName = process.env.E2E_DB_NAME?.trim() || "salonflow_e2e";
const adminUrl = new URL(baseUrl);
adminUrl.pathname = "/postgres";
await ensureDatabase(adminUrl.toString(), e2eDbName);

const e2eUrl = new URL(baseUrl);
e2eUrl.pathname = `/${e2eDbName}`;
assertLocalUrl(e2eUrl.toString(), "E2E_DATABASE_URL");

mkdirSync(path.join(root, "tmp"), { recursive: true });
writeFileSync(
  path.join(root, "tmp", "e2e-env.sh"),
  [
    `export E2E_DATABASE_URL=${JSON.stringify(e2eUrl.toString())}`,
    `export DATABASE_URL=${JSON.stringify(e2eUrl.toString())}`,
    `export EMAIL_MODE=log`,
    `export DEV_TENANT_SLUG=${JSON.stringify(slug)}`,
    "",
  ].join("\n"),
  "utf8"
);
writeFileSync(
  path.join(root, "tmp", "e2e.json"),
  JSON.stringify(
    {
      databaseUrl: e2eUrl.toString(),
      baseUrl: process.env.E2E_BASE_URL ?? "http://localhost:3000",
      tenantSlug: slug,
    },
    null,
    2
  ),
  "utf8"
);

const env = {
  ...process.env,
  DATABASE_URL: e2eUrl.toString(),
  E2E_DATABASE_URL: e2eUrl.toString(),
  EMAIL_MODE: "log",
  DEV_TENANT_SLUG: slug,
};

run("node", ["scripts/migrate.mjs"], env);
run("node", ["scripts/seed.mjs"], env);

const outbox = path.join(root, "tmp", "outbox");
rmSync(outbox, { recursive: true, force: true });
mkdirSync(outbox, { recursive: true });

console.log(`[e2e] prepared DB ${e2eDbName} (tenant=${slug})`);
