import pool from "@/lib/db";
import { emailVerificationEmail } from "@/lib/emails/email-verification";
import { sendEmail } from "@/lib/emails/send";
import { sendWhatsAppNotification } from "@/lib/notify/whatsapp";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { NextResponse } from "next/server";

const VERIFICATION_TOKEN_TTL_HOURS = 24;

type SignupPayload = {
  firstName?: string;
  lastName?: string;
  workEmail?: string;
  password?: string;
  company?: string;
  role?: string;
  marketingOptIn?: boolean;
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

async function generateUniqueSlug(baseInput: string) {
  const base = slugify(baseInput) || "salon";
  let candidate = base;
  let index = 1;

  while (true) {
    const existing = await pool.query("SELECT 1 FROM tenants WHERE slug = $1 LIMIT 1", [
      candidate,
    ]);
    if (existing.rowCount === 0) return candidate;
    index += 1;
    candidate = `${base}-${index}`;
  }
}

function buildVerifyUrl(token: string) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const base = appUrl ? appUrl.replace(/\/$/, "") : "http://localhost:3000";
  return `${base}/api/auth/verify-email?token=${token}`;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as SignupPayload;

    const firstName = (body.firstName ?? "").trim();
    const lastName = (body.lastName ?? "").trim();
    const workEmail = (body.workEmail ?? "").trim().toLowerCase();
    const password = body.password ?? "";
    const company = (body.company ?? "").trim();
    const role = (body.role ?? "").trim();

    if (!firstName || !lastName || !workEmail || !password || !role) {
      return NextResponse.json(
        { error: "Please fill all required fields." },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const salonName = company || `${firstName} ${lastName} Studio`;
    const slug = await generateUniqueSlug(company || `${firstName}-${lastName}`);
    const passwordHash = await bcrypt.hash(password, 10);

    const client = await pool.connect();
    let tenantId: string;
    let rawToken: string;
    try {
      await client.query("BEGIN");

      const tenant = await client.query(
        `INSERT INTO tenants (
           name,
           slug,
           owner_email,
           owner_first_name,
           owner_last_name,
           owner_role,
           plan_tier,
           primary_color,
           password_hash,
           website_template,
           tenant_status,
           website_status,
           trial_started_at,
           trial_ends_at,
           is_admin
         )
         VALUES (
           $1, $2, $3, $4, $5, $6,
           'hub',
           '#7C3AED',
           $7,
           'signature',
           'pending_verification',
           'draft',
           NOW(),
           NOW() + INTERVAL '14 days',
           false
         )
         RETURNING id, slug, name`,
        [salonName, slug, workEmail, firstName, lastName, role, passwordHash]
      );

      tenantId = tenant.rows[0].id as string;

      await client.query(
        `INSERT INTO staff (tenant_id, name, role, email)
         VALUES ($1, $2, $3, $4)`,
        [tenantId, `${firstName} ${lastName}`.trim(), role, workEmail]
      );

      // Generate email verification token
      rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

      await client.query(
        `INSERT INTO email_verification_tokens (tenant_id, token_hash, expires_at)
         VALUES ($1, $2, NOW() + ($3::text || ' hours')::interval)`,
        [tenantId, tokenHash, VERIFICATION_TOKEN_TTL_HOURS]
      );

      await client.query("COMMIT");
    } catch (error: unknown) {
      await client.query("ROLLBACK").catch(() => undefined);
      const message =
        error instanceof Error ? error.message : "Unable to create account.";

      if (message.includes("duplicate key value")) {
        return NextResponse.json(
          { error: "This account already exists. Please sign in." },
          { status: 409 }
        );
      }

      return NextResponse.json({ error: message }, { status: 500 });
    } finally {
      client.release();
    }

    // Send verification email fire-and-forget — the account is already created so
    // we don't block the HTTP response on the email provider's latency.
    // Failures are logged to console; user can always resend from /verify-email.
    const verifyUrl = buildVerifyUrl(rawToken);
    const { subject, html } = emailVerificationEmail({ verifyUrl });
    void sendEmail({
      to: workEmail,
      subject,
      html,
      from: "SoloHub <hello@solohub.nl>",
    }).catch((err) => console.error("[signup] verification email failed", err));

    // Fire-and-forget WhatsApp notification to founder
    void sendWhatsAppNotification(
      `🎉 New signup on SoloHub\n\n` +
      `👤 ${firstName} ${lastName}\n` +
      `📧 ${workEmail}\n` +
      `💼 ${salonName}\n` +
      `🏷️ ${role}\n` +
      `⏳ Awaiting email verification`
    );

    return NextResponse.json(
      {
        ok: true,
        pendingVerification: true,
        email: workEmail,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Unable to create account.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
