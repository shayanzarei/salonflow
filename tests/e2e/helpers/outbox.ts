import { readdir, readFile, rm, mkdir } from "node:fs/promises";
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

async function listOutboxFiles(): Promise<string[]> {
  const dir = outboxDir();
  try {
    const names = await readdir(dir);
    return names
      .filter((n) => n.endsWith(".html"))
      .map((n) => path.join(dir, n))
      .sort();
  } catch {
    return [];
  }
}

export async function waitForOutboxEmail(opts: {
  toIncludes?: string;
  subjectIncludes?: string;
  timeoutMs?: number;
}): Promise<OutboxFile> {
  const timeoutMs = opts.timeoutMs ?? 20_000;
  const started = Date.now();

  while (Date.now() - started < timeoutMs) {
    const files = await listOutboxFiles();
    for (const file of files.reverse()) {
      const html = await readFile(file, "utf8");
      if (!html.includes("kind:</strong> email")) continue;
      const toMatch = html.match(/<strong>to:<\/strong>\s*([^<]+)/i);
      const subjectMatch = html.match(/<strong>subject:<\/strong>\s*([^<]+)/i);
      const to = (toMatch?.[1] ?? "").trim();
      const subject = (subjectMatch?.[1] ?? "").trim();
      if (opts.toIncludes && !to.toLowerCase().includes(opts.toIncludes.toLowerCase())) {
        continue;
      }
      if (
        opts.subjectIncludes &&
        !subject.toLowerCase().includes(opts.subjectIncludes.toLowerCase())
      ) {
        continue;
      }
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

export function extractFirstHref(html: string, includes: string): string {
  const re = /href=["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    const href = match[1];
    if (href.includes(includes)) return href;
  }
  throw new Error(`No href containing "${includes}" in outbox HTML`);
}
