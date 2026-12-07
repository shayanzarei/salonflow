#!/usr/bin/env node
/**
 * Apply SQL migrations in db/migrations/public/ in lexical order.
 *
 * Usage:
 *   npm run db:migrate
 *     (loads DATABASE_URL from .env.local via --env-file)
 *   npm run db:migrate:mark-applied
 *   DATABASE_URL=postgresql://… node scripts/migrate.mjs
 *     (CI / override without .env.local — used by GitHub Actions)
 *
 * Tracks applied files in public.schema_migrations (name, applied_at).
 * Skips already-applied files. Exits non-zero on failure.
 *
 * Production / hand-bootstrapped DBs: do NOT run plain migrate if tables
 * already exist but schema_migrations is empty — 001_init uses bare
 * CREATE TABLE and will fail. Use mark-applied once to record 001–NN as
 * applied without re-running SQL, then use migrate for future files.
 * See docs/local-setup.md.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, "../db/migrations/public");

const mode = process.argv.includes("--mark-applied")
  ? "mark-applied"
  : "apply";

async function listMigrationFiles() {
  const entries = await readdir(MIGRATIONS_DIR);
  return entries
    .filter((name) => name.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b));
}

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error(
      "DATABASE_URL is unset. Source it from .env.local or your shell before running."
    );
    process.exit(1);
  }

  const client = new pg.Client({ connectionString: databaseUrl });
  client.on("notice", (notice) => {
    if (notice.message) console.log(notice.message);
  });
  await client.connect();

  try {
    await ensureMigrationsTable(client);
    const files = await listMigrationFiles();

    if (files.length === 0) {
      console.log("No .sql migrations found.");
      return;
    }

    const { rows: appliedRows } = await client.query(
      `SELECT name FROM schema_migrations`
    );
    const applied = new Set(appliedRows.map((row) => row.name));

    if (mode === "mark-applied") {
      let marked = 0;
      let already = 0;
      for (const name of files) {
        if (applied.has(name)) {
          console.log(`already ${name}`);
          already += 1;
          continue;
        }
        await client.query(
          `INSERT INTO schema_migrations (name) VALUES ($1)
           ON CONFLICT (name) DO NOTHING`,
          [name]
        );
        console.log(`mark   ${name}`);
        marked += 1;
      }
      console.log(`Done. marked=${marked} already=${already} mode=mark-applied`);
      return;
    }

    let ran = 0;
    let skipped = 0;

    for (const name of files) {
      if (applied.has(name)) {
        console.log(`skip  ${name}`);
        skipped += 1;
        continue;
      }

      const sql = await readFile(path.join(MIGRATIONS_DIR, name), "utf8");
      console.log(`apply ${name}`);

      try {
        // Do not wrap in an outer transaction: several migrations already
        // contain their own BEGIN/COMMIT (e.g. 016, 017).
        await client.query(sql);
        await client.query(
          `INSERT INTO schema_migrations (name) VALUES ($1)`,
          [name]
        );
        ran += 1;
      } catch (err) {
        console.error(`Failed on ${name}:`, err.message ?? err);
        console.error(
          "If this database already has schema from before schema_migrations existed, run:\n  npm run db:migrate:mark-applied\nthen re-run db:migrate for new files only."
        );
        process.exitCode = 1;
        return;
      }
    }

    console.log(`Done. applied=${ran} skipped=${skipped}`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
