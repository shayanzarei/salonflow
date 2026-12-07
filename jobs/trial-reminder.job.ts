import pool from "@/lib/db";
import { trialBetaContinueEmail } from "@/lib/emails/trial-beta";
import { trialWarningEmail, trialExpiredEmail } from "@/lib/emails/trial-expiry";
import { sendEmail } from "@/lib/emails/send";
import { inngest } from "@/lib/inngest";
import { hasBetaAccess, isBetaModeEnabled } from "@/lib/tenant-access";

/**
 * Daily cron job that sends trial lifecycle emails.
 *
 * BW-02: while BETA_MODE is on, admin-approved (published) tenants do not
 * receive lockout wording. They get a one-time neutral "you're on the free
 * beta" note on expiry instead. Unapproved tenants keep the existing emails.
 */
export const sendTrialEmails = inngest.createFunction(
  {
    id: "send-trial-emails",
    name: "Send trial lifecycle emails",
    triggers: [{ cron: "0 9 * * *" }], // 09:00 UTC every day
  },
  async () => {
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "https://app.solohub.nl").replace(/\/$/, "");
    const billingUrl = `${appUrl}/settings/billing`;
    const betaMode = isBetaModeEnabled();

    const now = new Date();

    // ── 3-day warning ─────────────────────────────────────────────────────────
    const warningWindowStart = new Date(now.getTime() + 2.5 * 24 * 60 * 60 * 1000);
    const warningWindowEnd = new Date(now.getTime() + 3.5 * 24 * 60 * 60 * 1000);

    const warningResult = await pool.query(
      `SELECT id, owner_email, owner_first_name, name, trial_ends_at, website_status
       FROM tenants
       WHERE tenant_status = 'trial'
         AND trial_ends_at BETWEEN $1 AND $2
         AND trial_warning_3d_sent_at IS NULL`,
      [warningWindowStart, warningWindowEnd]
    );

    let warningSent = 0;
    let warningSkippedBeta = 0;
    for (const tenant of warningResult.rows) {
      const email = tenant.owner_email as string | null;
      if (!email) continue;

      // Approved + beta: skip lockout warning entirely.
      if (
        hasBetaAccess(
          { website_status: tenant.website_status as string },
          betaMode
        )
      ) {
        warningSkippedBeta++;
        continue;
      }

      const { subject, html } = trialWarningEmail({
        firstName: (tenant.owner_first_name as string | null) ?? (tenant.name as string),
        trialEndsAt: new Date(tenant.trial_ends_at as string),
        billingUrl,
      });

      const ok = await sendEmail({
        to: email,
        subject,
        html,
        from: "SoloHub <hello@solohub.nl>",
      });

      if (ok) {
        await pool.query(
          `UPDATE tenants SET trial_warning_3d_sent_at = NOW() WHERE id = $1`,
          [tenant.id]
        );
        warningSent++;
      }
    }

    // ── Expiry notice ─────────────────────────────────────────────────────────
    const expiredResult = await pool.query(
      `SELECT id, owner_email, owner_first_name, name, website_status
       FROM tenants
       WHERE tenant_status = 'trial'
         AND trial_ends_at < NOW()
         AND trial_expired_email_sent_at IS NULL`
    );

    let expiredSent = 0;
    let betaContinueSent = 0;
    for (const tenant of expiredResult.rows) {
      const email = tenant.owner_email as string | null;
      if (!email) continue;

      const firstName =
        (tenant.owner_first_name as string | null) ?? (tenant.name as string);

      let subject: string;
      let html: string;
      if (
        hasBetaAccess(
          { website_status: tenant.website_status as string },
          betaMode
        )
      ) {
        ({ subject, html } = trialBetaContinueEmail({ firstName }));
      } else {
        ({ subject, html } = trialExpiredEmail({ firstName, billingUrl }));
      }

      const ok = await sendEmail({
        to: email,
        subject,
        html,
        from: "SoloHub <hello@solohub.nl>",
      });

      if (ok) {
        await pool.query(
          `UPDATE tenants SET trial_expired_email_sent_at = NOW() WHERE id = $1`,
          [tenant.id]
        );
        if (
          hasBetaAccess(
            { website_status: tenant.website_status as string },
            betaMode
          )
        ) {
          betaContinueSent++;
        } else {
          expiredSent++;
        }
      }
    }

    return { warningSent, warningSkippedBeta, expiredSent, betaContinueSent };
  }
);
