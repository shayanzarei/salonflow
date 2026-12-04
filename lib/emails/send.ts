import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { Resend } from "resend";

function emailMode(): "log" | "send" {
  const raw = process.env.EMAIL_MODE?.trim().toLowerCase();
  if (raw === "send") return "send";
  if (raw === "log") return "log";
  // Default to log outside production so local/dev never hits Resend.
  return process.env.NODE_ENV === "production" ? "send" : "log";
}

async function writeOutbox(kind: "email" | "whatsapp", payload: {
  to: string;
  subject?: string;
  html?: string;
  body?: string;
  from?: string;
}) {
  const dir = path.join(process.cwd(), "tmp", "outbox");
  await mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const safeTo = payload.to.replace(/[^a-zA-Z0-9@.+/_-]/g, "_").slice(0, 80);
  const file = path.join(dir, `${stamp}_${kind}_${safeTo}.html`);
  const html =
    payload.html ??
    `<pre>${(payload.body ?? "").replace(/[&<>]/g, (c) =>
      c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;"
    )}</pre>`;
  const document = `<!doctype html>
<html><head><meta charset="utf-8"><title>${payload.subject ?? kind}</title></head>
<body>
<p><strong>kind:</strong> ${kind}</p>
<p><strong>to:</strong> ${payload.to}</p>
${payload.from ? `<p><strong>from:</strong> ${payload.from}</p>` : ""}
${payload.subject ? `<p><strong>subject:</strong> ${payload.subject}</p>` : ""}
<hr/>
${html}
</body></html>`;
  await writeFile(file, document, "utf8");
  console.info(`[outbox] wrote ${file}`);
  return true;
}

export async function sendEmail({
  to,
  subject,
  html,
  from,
}: {
  to: string;
  subject: string;
  html: string;
  from?: string;
}) {
  try {
    if (emailMode() === "log") {
      return writeOutbox("email", { to, subject, html, from });
    }

    const resend = new Resend(process.env.RESEND_API_KEY);

    const { error } = await resend.emails.send({
      from: from ?? "SoloHub <bookings@solohub.nl>",
      to,
      subject,
      html,
    });

    if (error) {
      console.error("Email send error:", error);
      return false;
    }

    return true;
  } catch (err) {
    console.error("Email error:", err);
    return false;
  }
}
