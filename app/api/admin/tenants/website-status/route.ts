import { requireAdmin } from "@/lib/auth/require-admin";
import pool from "@/lib/db";
import {
  websiteApprovedEmail,
  websiteRejectedEmail,
} from "@/lib/emails/website-review";
import { sendEmail } from "@/lib/emails/send";
import {
  dashboardAppUrl,
  publicTenantSiteUrl,
  resolveOwnerLocale,
} from "@/lib/owner-locale";
import { computeTrialExtensionOnApprove } from "@/lib/tenant-access";
import { NextRequest, NextResponse } from "next/server";

/**
 * BILL-01 — website approval only.
 * Mutates website_status / website_published_at / website_review_note
 * (and may extend trial_ends_at for fairness). Never writes tenant_status;
 * Stripe webhook + provisioning (plus the separate admin lifecycle form)
 * own billing status.
 */
export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  try {
    const formData = await req.formData();
    const tenantId = formData.get("tenant_id") as string;
    const websiteStatus = (formData.get("website_status") as string) || "draft";
    const noteRaw = (formData.get("website_review_note") as string) || "";
    const note = noteRaw.trim() || null;

    if (!tenantId) {
      return NextResponse.json({ error: "tenant_id required" }, { status: 400 });
    }

    if (!["draft", "pending_approval", "published"].includes(websiteStatus)) {
      return NextResponse.json({ error: "Invalid website status" }, { status: 400 });
    }

    const currentRes = await pool.query(
      `SELECT id, name, slug, owner_email, owner_first_name, tenant_status,
              trial_ends_at, website_status, iana_timezone
         FROM tenants
        WHERE id = $1`,
      [tenantId]
    );
    const current = currentRes.rows[0] as
      | {
          id: string;
          name: string;
          slug: string;
          owner_email: string | null;
          owner_first_name: string | null;
          tenant_status: string;
          trial_ends_at: string | Date | null;
          website_status: string;
          iana_timezone: string | null;
        }
      | undefined;

    if (!current) {
      return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
    }

    if (websiteStatus === "draft" && !note) {
      return NextResponse.json(
        { error: "A review note is required when moving a site back to draft." },
        { status: 400 }
      );
    }

    const now = new Date();
    let reviewNote: string | null = note;
    let nextTrialEndsAt: Date | null = null;
    let previousTrialEndsAt: Date | null = null;

    if (websiteStatus === "published") {
      const extension = computeTrialExtensionOnApprove({
        tenantStatus: current.tenant_status,
        trialEndsAt: current.trial_ends_at,
        now,
      });
      if (extension) {
        previousTrialEndsAt = extension.previousEndsAt;
        nextTrialEndsAt = extension.nextEndsAt;
        const record = `Trial extended on approval: ${extension.previousEndsAt.toISOString()} → ${extension.nextEndsAt.toISOString()}`;
        console.info(`[website-status] ${record} tenant=${tenantId}`);
        // Keep any admin note; otherwise record the extension for ops visibility.
        reviewNote = note ? `${note}\n\n${record}` : record;
      } else {
        // Clear prior rejection feedback on a clean approve.
        reviewNote = note;
      }
    }

    if (nextTrialEndsAt) {
      await pool.query(
        `UPDATE tenants
            SET website_status = $1,
                website_published_at = CASE
                  WHEN $1 = 'published' THEN NOW()
                  ELSE website_published_at
                END,
                website_review_note = $2,
                trial_ends_at = $3
          WHERE id = $4`,
        [websiteStatus, reviewNote, nextTrialEndsAt.toISOString(), tenantId]
      );
    } else {
      await pool.query(
        `UPDATE tenants
            SET website_status = $1,
                website_published_at = CASE
                  WHEN $1 = 'published' THEN NOW()
                  ELSE website_published_at
                END,
                website_review_note = $2
          WHERE id = $3`,
        [websiteStatus, reviewNote, tenantId]
      );
    }

    const locale = resolveOwnerLocale({
      ianaTimezone: current.iana_timezone,
    });
    const firstName = current.owner_first_name?.trim() || current.name;
    const ownerEmail = current.owner_email?.trim();

    if (ownerEmail) {
      if (websiteStatus === "published") {
        const mail = websiteApprovedEmail({
          firstName,
          publicUrl: publicTenantSiteUrl(current.slug),
          locale,
        });
        void sendEmail({
          to: ownerEmail,
          subject: mail.subject,
          html: mail.html,
          from: "SoloHub <hello@solohub.nl>",
        }).catch((err: unknown) => {
          console.error("[website-status] approve email failed", err);
        });
      } else if (websiteStatus === "draft" && note) {
        const mail = websiteRejectedEmail({
          firstName,
          note,
          dashboardUrl: dashboardAppUrl("/dashboard"),
          locale,
        });
        void sendEmail({
          to: ownerEmail,
          subject: mail.subject,
          html: mail.html,
          from: "SoloHub <hello@solohub.nl>",
        }).catch((err: unknown) => {
          console.error("[website-status] reject email failed", err);
        });
      }
    }

    if (previousTrialEndsAt && nextTrialEndsAt) {
      // Already logged above; keep both dates in the response path via note.
    }

    return NextResponse.redirect(new URL(`/admin/tenants/${tenantId}`, req.url));
  } catch (err: unknown) {
    const error = err instanceof Error ? err : new Error("Unknown error");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
