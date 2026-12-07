import { execFileSync } from "node:child_process";
import path from "node:path";
import { e2eDatabaseUrl } from "./env";

/**
 * Run the 24h reminder path (mirrors jobs/reminder.job.ts) against the e2e DB.
 */
export function runTwentyFourHourRemindersOnce(): {
  matched: number;
  sent: number;
} {
  const databaseUrl = e2eDatabaseUrl();
  const out = execFileSync(
    path.join(process.cwd(), "node_modules", ".bin", "tsx"),
    [path.join(process.cwd(), "scripts", "e2e-run-reminders.ts")],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        DATABASE_URL: databaseUrl,
        EMAIL_MODE: "log",
      },
      cwd: process.cwd(),
    }
  );
  const line = out
    .trim()
    .split("\n")
    .reverse()
    .find((l) => l.startsWith("{"));
  if (!line) throw new Error(`Reminder script produced no JSON: ${out}`);
  return JSON.parse(line) as { matched: number; sent: number };
}
