/**
 * Sends a WhatsApp message via the Twilio REST API, or writes to the local
 * outbox when EMAIL_MODE=log / non-production.
 *
 * Required env vars (send mode):
 *   TWILIO_ACCOUNT_SID
 *   TWILIO_AUTH_TOKEN
 *   TWILIO_WHATSAPP_FROM  e.g. whatsapp:+14155238886
 *   TWILIO_WHATSAPP_TO    e.g. whatsapp:+31612345678
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

function notifyMode(): "log" | "send" {
  const raw = process.env.EMAIL_MODE?.trim().toLowerCase();
  if (raw === "send") return "send";
  if (raw === "log") return "log";
  return process.env.NODE_ENV === "production" ? "send" : "log";
}

export async function sendWhatsAppNotification(body: string): Promise<void> {
  if (notifyMode() === "log") {
    const dir = path.join(process.cwd(), "tmp", "outbox");
    await mkdir(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const file = path.join(dir, `${stamp}_whatsapp.html`);
    const escaped = body.replace(/[&<>]/g, (c) =>
      c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;"
    );
    await writeFile(
      file,
      `<!doctype html><html><body><pre>${escaped}</pre></body></html>`,
      "utf8"
    );
    console.info(`[outbox] wrote ${file}`);
    return;
  }

  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_WHATSAPP_FROM;
  const to = process.env.TWILIO_WHATSAPP_TO;

  if (!accountSid || !authToken || !from || !to) {
    console.warn("[whatsapp] Twilio env vars not set — skipping WhatsApp notification");
    return;
  }

  const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
  const credentials = Buffer.from(`${accountSid}:${authToken}`).toString("base64");

  const params = new URLSearchParams({ From: from, To: to, Body: body });

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  if (!res.ok) {
    const text = await res.text();
    console.error("[whatsapp] Twilio error", res.status, text);
  }
}
