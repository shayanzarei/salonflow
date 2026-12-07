/**
 * Lightweight globalSetup: ensure tmp/e2e.json exists for helpers.
 * DB migrate/seed happens in scripts/e2e-prepare.mjs (webServer starts first).
 */
import { access } from "node:fs/promises";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: path.join(process.cwd(), ".env.local") });

export default async function globalSetup() {
  const slug = process.env.SEED_TENANT_SLUG?.trim().toLowerCase();
  if (!slug) throw new Error("SEED_TENANT_SLUG missing");
  if (slug === "lona") throw new Error("Refusing e2e: SEED_TENANT_SLUG=lona");

  // webServer (prepare) usually runs first; if not, helpers will fail clearly.
  try {
    await access(path.join(process.cwd(), "tmp", "e2e.json"));
  } catch {
    console.warn(
      "[e2e] tmp/e2e.json missing at globalSetup — webServer prepare should create it"
    );
  }
}
