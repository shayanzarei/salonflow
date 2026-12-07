import { config as loadEnv } from "dotenv";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { clearOutbox } from "./helpers/outbox";

loadEnv({ path: path.resolve(process.cwd(), ".env.local") });

export default async function globalSetup() {
  process.env.EMAIL_MODE = "log";
  if (process.env.SEED_TENANT_SLUG) {
    process.env.DEV_TENANT_SLUG = process.env.SEED_TENANT_SLUG;
  }

  await clearOutbox();

  // Re-seed so bookings/services/staff are deterministic for the suite.
  execFileSync("node", ["--env-file=.env.local", "scripts/seed.mjs"], {
    stdio: "inherit",
    env: { ...process.env, EMAIL_MODE: "log" },
  });
}
