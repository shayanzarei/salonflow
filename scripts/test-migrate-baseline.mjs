#!/usr/bin/env node
/**
 * Proves migrate is safe on a copy of the current local schema:
 * 1) Plain migrate on a schema-only clone without schema_migrations fails
 *    (001 CREATE TABLE).
 * 2) mark-applied then migrate succeeds (skipped=all / applied=0).
 *
 * Requires local Postgres and DATABASE_URL pointing at the source DB
 * (defaults to salonflow). Creates/drops salonflow_baseline_test.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SOURCE =
  process.env.DATABASE_URL ||
  "postgresql://shayanzarei@localhost:5432/salonflow";
const TEST_DB = "salonflow_baseline_test";
const TEST_URL = SOURCE.replace(/\/[^/?]+(\?|$)/, `/${TEST_DB}$1`);

function run(cmd, args, env = {}) {
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
  return res;
}

function psqlAdmin(sql) {
  // Connect to postgres DB for CREATE/DROP DATABASE
  const adminUrl = SOURCE.replace(/\/[^/?]+(\?|$)/, "/postgres$1");
  const res = spawnSync("psql", [adminUrl, "-v", "ON_ERROR_STOP=1", "-c", sql], {
    encoding: "utf8",
  });
  if (res.status !== 0) {
    throw new Error(`psql failed: ${res.stderr || res.stdout}`);
  }
}

async function main() {
  const src = new pg.Client({ connectionString: SOURCE });
  await src.connect();
  const { rows } = await src.query(
    `SELECT COUNT(*)::int AS n FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name = 'tenants'`
  );
  await src.end();
  if (!rows[0]?.n) {
    throw new Error("Source DB has no tenants table — refuse to clone.");
  }

  console.log("Recreating", TEST_DB, "from schema dump of source…");
  psqlAdmin(`DROP DATABASE IF EXISTS ${TEST_DB}`);
  psqlAdmin(`CREATE DATABASE ${TEST_DB}`);

  const dump = spawnSync(
    "pg_dump",
    ["--schema-only", "--no-owner", "--no-privileges", SOURCE],
    { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 }
  );
  if (dump.status !== 0) {
    throw new Error(`pg_dump failed: ${dump.stderr}`);
  }

  const load = spawnSync("psql", [TEST_URL, "-v", "ON_ERROR_STOP=1"], {
    encoding: "utf8",
    input: dump.stdout,
  });
  if (load.status !== 0) {
    throw new Error(`schema load failed: ${load.stderr || load.stdout}`);
  }

  // Drop schema_migrations if dump included it so we simulate hand-applied prod.
  const clean = new pg.Client({ connectionString: TEST_URL });
  await clean.connect();
  await clean.query(`DROP TABLE IF EXISTS schema_migrations`);
  await clean.end();

  console.log("Step 1: plain migrate on hand-applied schema (expect fail)…");
  const fail = run("node", ["scripts/migrate.mjs"], {
    DATABASE_URL: TEST_URL,
  });
  if (fail.status === 0) {
    throw new Error(
      "Expected migrate to fail on existing tables without schema_migrations"
    );
  }
  console.log("  ok — migrate failed as expected");

  console.log("Step 2: mark-applied…");
  const mark = run(
    "node",
    ["scripts/migrate.mjs", "--mark-applied"],
    { DATABASE_URL: TEST_URL }
  );
  if (mark.status !== 0) {
    throw new Error(`mark-applied failed: ${mark.stderr || mark.stdout}`);
  }
  console.log(mark.stdout.trim());

  console.log("Step 3: migrate after mark-applied (expect skip all)…");
  const ok = run("node", ["scripts/migrate.mjs"], {
    DATABASE_URL: TEST_URL,
  });
  if (ok.status !== 0) {
    throw new Error(`migrate after mark-applied failed: ${ok.stderr || ok.stdout}`);
  }
  if (!/applied=0/.test(ok.stdout) || !/skipped=\d+/.test(ok.stdout)) {
    throw new Error(`Unexpected migrate output:\n${ok.stdout}`);
  }
  console.log(ok.stdout.trim());

  psqlAdmin(`DROP DATABASE IF EXISTS ${TEST_DB}`);
  console.log("PASS: baseline mark-applied flow is safe on schema copy.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
