import { passwordResetEmail } from "@/lib/emails/password-reset";
import { sendEmail } from "@/lib/emails/send";
import { staffInviteOwnerNoticeEmail } from "@/lib/emails/staff-invite-owner";
import pool from "@/lib/db";
import { requireOwnerTenant } from "@/lib/auth/require-owner-tenant";
import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";

const INVITE_TOKEN_TTL_MINUTES = 60 * 24 * 7; // 7 days

function buildStaffInviteUrl(request: NextRequest, token: string) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (appUrl) {
    return `${appUrl.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(token)}`;
  }
  return `${request.nextUrl.origin}/reset-password?token=${encodeURIComponent(token)}`;
}

function redirectWithError(request: NextRequest, message: string) {
  const url = new URL("/staff/new", request.url);
  url.searchParams.set("error", message);
  return NextResponse.redirect(url, 303);
}

export async function POST(req: NextRequest) {
  const guard = await requireOwnerTenant();
  if (guard.error) return guard.error;

  const tenant = guard.tenant;
  const tenantId = tenant.id;

  try {
    const formData = await req.formData();

    const name = (formData.get("name") as string)?.trim();
    const role = (formData.get("role") as string)?.trim();
    const email = (formData.get("email") as string)?.trim().toLowerCase();

    if (!name || !role || !email) {
      return redirectWithError(req, "Please fill in all fields.");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return redirectWithError(req, "Invalid email address.");
    }

    const dup = await pool.query(
      `SELECT id, password_hash IS NOT NULL AS has_password
       FROM staff
       WHERE tenant_id = $1 AND LOWER(email) = LOWER($2)
       LIMIT 1`,
      [tenantId, email]
    );
    if (dup.rows[0]?.has_password) {
      return redirectWithError(
        req,
        "This email already has portal access on your team."
      );
    }
    if (dup.rows[0]?.id) {
      return redirectWithError(
        req,
        "This email is already on your team. Use a different address."
      );
    }

    const salonName = tenant.name ?? "Your salon";
    const ownerEmail = tenant.owner_email?.trim().toLowerCase() ?? null;

    const client = await pool.connect();
    let staffId: string;
    let rawToken: string;
    try {
      await client.query("BEGIN");
      const insertStaff = await client.query(
        `INSERT INTO staff (tenant_id, name, role, email)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [tenantId, name, role, email]
      );
      staffId = insertStaff.rows[0].id as string;

      rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      await client.query(
        `INSERT INTO staff_invite_tokens (staff_id, tenant_id, token_hash, expires_at)
         VALUES ($1, $2, $3, NOW() + ($4::text || ' minutes')::interval)`,
        [staffId, tenantId, tokenHash, String(INVITE_TOKEN_TTL_MINUTES)]
      );
      await client.query("COMMIT");
    } catch (err: unknown) {
      await client.query("ROLLBACK").catch(() => undefined);
      const message =
        err instanceof Error ? err.message : "Could not send invite.";
      if (
        message.includes("staff_invite_tokens") ||
        message.includes("does not exist")
      ) {
        return redirectWithError(
          req,
          "Database migration missing: run 015_staff_invite_tokens.sql"
        );
      }
      return redirectWithError(req, message);
    } finally {
      client.release();
    }

    const setupUrl = buildStaffInviteUrl(req, rawToken);
    const staffEmailPayload = passwordResetEmail({
      resetUrl: setupUrl,
      variant: "setup",
    });
    await sendEmail({
      to: email,
      subject: staffEmailPayload.subject,
      html: staffEmailPayload.html,
      from: "SoloHub <hello@solohub.nl>",
    });

    if (ownerEmail) {
      const ownerPayload = staffInviteOwnerNoticeEmail({
        salonName,
        inviteeName: name,
        inviteeEmail: email,
      });
      await sendEmail({
        to: ownerEmail,
        subject: ownerPayload.subject,
        html: ownerPayload.html,
        from: "SoloHub <hello@solohub.nl>",
      });
    }

    return NextResponse.redirect(new URL("/staff?invited=1", req.url), 303);
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Could not send invite.";
    return redirectWithError(req, message);
  }
}
