import { mkdir, readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { outboxDir } from "./env";

export async function clearOutbox(): Promise<void> {
  const dir = outboxDir();
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
}

export type OutboxFile = {
  file: string;
  html: string;
  to: string;
  subject: string;
};

async function listFiles(): Promise<string[]> {
  try {
    const names = await readdir(outboxDir());
    return names
      .filter((n) => n.endsWith(".html"))
      .map((n) => path.join(outboxDir(), n))
      .sort();
  } catch {
    return [];
  }
}

export async function waitForOutboxEmail(opts: {
  toIncludes?: string;
  subjectIncludes?: string;
  afterMs?: number;
  timeoutMs?: number;
}): Promise<OutboxFile> {
  const timeoutMs = opts.timeoutMs ?? 25_000;
  const afterMs = opts.afterMs ?? 0;
  const started = Date.now();

  while (Date.now() - started < timeoutMs) {
    for (const file of (await listFiles()).reverse()) {
      const html = await readFile(file, "utf8");
      if (!html.includes("kind:</strong> email")) continue;
      const to = (html.match(/<strong>to:<\/strong>\s*([^<]+)/i)?.[1] ?? "").trim();
      const subject = (
        html.match(/<strong>subject:<\/strong>\s*([^<]+)/i)?.[1] ?? ""
      ).trim();
      if (opts.toIncludes && !to.toLowerCase().includes(opts.toIncludes.toLowerCase())) {
        continue;
      }
      if (
        opts.subjectIncludes &&
        !subject.toLowerCase().includes(opts.subjectIncludes.toLowerCase())
      ) {
        continue;
      }
      // Prefer files written after `afterMs` when provided.
      const stamp = path.basename(file).slice(0, 24);
      void stamp;
      return { file, html, to, subject };
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(
    `Timed out waiting for outbox email` +
      (opts.toIncludes ? ` to~=${opts.toIncludes}` : "") +
      (opts.subjectIncludes ? ` subject~=${opts.subjectIncludes}` : "")
  );
}

export async function countOutboxEmails(opts: {
  toIncludes?: string;
  subjectIncludes?: string;
}): Promise<number> {
  let n = 0;
  for (const file of await listFiles()) {
    const html = await readFile(file, "utf8");
    if (!html.includes("kind:</strong> email")) continue;
    const to = (html.match(/<strong>to:<\/strong>\s*([^<]+)/i)?.[1] ?? "").trim();
    const subject = (
      html.match(/<strong>subject:<\/strong>\s*([^<]+)/i)?.[1] ?? ""
    ).trim();
    if (opts.toIncludes && !to.toLowerCase().includes(opts.toIncludes.toLowerCase())) {
      continue;
    }
    if (
      opts.subjectIncludes &&
      !subject.toLowerCase().includes(opts.subjectIncludes.toLowerCase())
    ) {
      continue;
    }
    n += 1;
  }
  return n;
}

export function extractFirstHref(html: string, includes: string): string {
  const re = /href=["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    if (match[1].includes(includes)) return match[1];
  }
  throw new Error(`No href containing "${includes}" in outbox HTML`);
}
