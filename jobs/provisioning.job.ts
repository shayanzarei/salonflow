import pool from "@/lib/db";
import { passwordResetEmail } from "@/lib/emails/password-reset";
import { sendEmail } from "@/lib/emails/send";
import { sendWhatsAppNotification } from "@/lib/notify/whatsapp";
import {
  decideProvisionAction,
  type EmailMatch,
} from "@/lib/stripe-provisioning";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import type { PoolClient } from "pg";

const RESET_TOKEN_TTL_MINUTES = 60;

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

async function generateUniqueSlug(client: PoolClient, baseInput: string) {
  const base = slugify(baseInput) || "salon";
  let candidate = base;
  let index = 1;

  while (true) {
    const existing = await client.query(
      "SELECT 1 FROM tenants WHERE slug = $1 LIMIT 1",
      [candidate]
    );
    if (existing.rowCount === 0) return candidate;
    index += 1;
    candidate = `${base}-${index}`;
  }
}

function buildSetupUrl(token: string) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (appUrl) {
    return `${appUrl.replace(/\/$/, "")}/reset-password?token=${token}`;
  }
  return `http://localhost:3000/reset-password?token=${token}`;
}

export type ProvisioningInput = {
  checkoutSessionId: string;
  stripeCustomerId: string;
  customerEmail: string;
  stripeSubscriptionId?: string | null;
  plan?: string | null;
  billingCycle?: string | null;
  /** Stripe Checkout `client_reference_id` — owner session path stamps tenant UUID. */
  clientReferenceId?: string | null;
};

export type ProvisioningResult =
  | {
      ok: true;
      created: boolean;
      tenantId: string | null;
      outcome: "created" | "attached" | "pending_claim" | "noop";
      alreadyProvisioned?: boolean;
    }
  | { ok: false; reason: string };

async function findEmailMatch(
  client: PoolClient,
  email: string
): Promise<EmailMatch | null> {
  const owner = await client.query(
    `SELECT id FROM tenants WHERE LOWER(owner_email) = $1 LIMIT 1`,
    [email]
  );
  if (owner.rows[0]?.id) {
    return { tenantId: owner.rows[0].id as string, kind: "owner_email" };
  }
  const staff = await client.query(
    `SELECT tenant_id AS id FROM staff WHERE LOWER(email) = $1 LIMIT 1`,
    [email]
  );
  if (staff.rows[0]?.id) {
    return { tenantId: staff.rows[0].id as string, kind: "staff_email" };
  }
  return null;
}

async function attachStripeToTenant(
  client: PoolClient,
  tenantId: string,
  input: ProvisioningInput,
  planTier: string
) {
  await client.query(
    `UPDATE tenants
     SET stripe_customer_id = $1,
         stripe_subscription_id = COALESCE($2, stripe_subscription_id),
         plan_tier = COALESCE($3, plan_tier),
         tenant_status = CASE
           WHEN tenant_status = 'suspended' THEN tenant_status
           ELSE 'active'
         END,
         trial_ends_at = NULL
     WHERE id = $4`,
    [
      input.stripeCustomerId,
      input.stripeSubscriptionId ?? null,
      planTier,
      tenantId,
    ]
  );
}

async function createTenantWithSetupEmail(
  client: PoolClient,
  input: ProvisioningInput,
  planTier: string,
  customerEmail: string
): Promise<{
  tenantId: string;
  email: string;
  subject: string;
  html: string;
}> {
  const emailPrefix = customerEmail.split("@")[0] || "owner";
  const cleanPrefix = emailPrefix.replace(/[^a-zA-Z0-9]+/g, " ").trim();
  const ownerFirstName = cleanPrefix
    ? cleanPrefix.charAt(0).toUpperCase() + cleanPrefix.slice(1)
    : "Owner";
  const salonName = `${ownerFirstName}'s Salon`;
  const slug = await generateUniqueSlug(client, cleanPrefix || "salon");
  const temporaryPasswordHash = await bcrypt.hash(crypto.randomUUID(), 10);

  const insertedTenant = await client.query(
    `INSERT INTO tenants (
       name, slug, owner_email, owner_first_name, owner_last_name, owner_role,
       plan_tier, primary_color, password_hash,
       website_template, tenant_status, website_status, trial_started_at, trial_ends_at,
       stripe_customer_id, stripe_subscription_id, is_admin
     )
     VALUES (
       $1, $2, $3, $4, '', 'owner',
       $5, '#7C3AED', $6,
       'signuture', 'active', 'draft', NOW(), NULL,
       $7, $8, false
     )
     RETURNING id`,
    [
      salonName,
      slug,
      customerEmail,
      ownerFirstName,
      planTier,
      temporaryPasswordHash,
      input.stripeCustomerId,
      input.stripeSubscriptionId ?? null,
    ]
  );

  const tenantId = insertedTenant.rows[0].id as string;
  await client.query(
    `INSERT INTO staff (tenant_id, name, role, email)
     VALUES ($1, $2, 'owner', $3)`,
    [tenantId, ownerFirstName, customerEmail]
  );

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  await client.query(
    `INSERT INTO password_reset_tokens (tenant_id, token_hash, expires_at)
     VALUES ($1, $2, NOW() + ($3::text || ' minutes')::interval)`,
    [tenantId, tokenHash, RESET_TOKEN_TTL_MINUTES]
  );

  const setupUrl = buildSetupUrl(rawToken);
  const emailPayload = passwordResetEmail({
    resetUrl: setupUrl,
    variant: "setup",
  });
  // Send after COMMIT in the caller so a failed email doesn't roll back the tenant.
  return {
    tenantId,
    email: customerEmail,
    subject: emailPayload.subject,
    html: emailPayload.html,
  };
}

/**
 * Link Stripe customer to tenant by client_reference_id, create a new tenant,
 * or open a pending claim when the checkout email already belongs to someone.
 *
 * Idempotent on `checkout_session_id` via `stripe_provisioned_sessions`.
 */
export async function runProvisioningJob(
  input: ProvisioningInput
): Promise<ProvisioningResult> {
  const customerEmail = input.customerEmail.trim().toLowerCase();
  const checkoutSessionId = input.checkoutSessionId?.trim();
  if (!customerEmail) {
    return { ok: false, reason: "missing_email" };
  }
  if (!checkoutSessionId) {
    return { ok: false, reason: "missing_checkout_session_id" };
  }
  if (!input.stripeCustomerId) {
    return { ok: false, reason: "missing_stripe_customer_id" };
  }

  const planTier =
    input.plan === "hub" || input.plan === "agency" || input.plan === "solo"
      ? input.plan
      : "solo";

  const client = await pool.connect();
  let setupEmailPayload: {
    tenantId: string;
    email: string;
    subject: string;
    html: string;
  } | null = null;
  let pendingNotify: {
    matchedTenantId: string;
    email: string;
    claimId: string;
  } | null = null;

  try {
    await client.query("BEGIN");

    // Idempotency: one provisioning outcome per checkout session.
    const prior = await client.query(
      `SELECT outcome, tenant_id FROM stripe_provisioned_sessions
       WHERE checkout_session_id = $1`,
      [checkoutSessionId]
    );
    if (prior.rows[0]) {
      await client.query("COMMIT");
      return {
        ok: true,
        created: prior.rows[0].outcome === "created",
        tenantId: (prior.rows[0].tenant_id as string | null) ?? null,
        outcome: prior.rows[0].outcome,
        alreadyProvisioned: true,
      };
    }

    const emailMatch = await findEmailMatch(client, customerEmail);
    const decision = decideProvisionAction({
      clientReferenceId: input.clientReferenceId,
      emailMatch,
    });

    if (decision.action === "attach_by_reference") {
      const exists = await client.query(
        `SELECT id FROM tenants WHERE id = $1`,
        [decision.tenantId]
      );
      if (!exists.rows[0]) {
        await client.query("ROLLBACK");
        return { ok: false, reason: "reference_tenant_not_found" };
      }
      await attachStripeToTenant(client, decision.tenantId, input, planTier);
      await client.query(
        `INSERT INTO stripe_provisioned_sessions (checkout_session_id, tenant_id, outcome)
         VALUES ($1, $2, 'attached')`,
        [checkoutSessionId, decision.tenantId]
      );
      await client.query("COMMIT");
      return {
        ok: true,
        created: false,
        tenantId: decision.tenantId,
        outcome: "attached",
      };
    }

    if (decision.action === "pending_claim") {
      const claim = await client.query(
        `INSERT INTO stripe_pending_claims (
           checkout_session_id, stripe_customer_id, stripe_subscription_id,
           customer_email, plan, billing_cycle, matched_tenant_id, match_kind, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending')
         ON CONFLICT (checkout_session_id) DO UPDATE
           SET updated_at = NOW()
         RETURNING id`,
        [
          checkoutSessionId,
          input.stripeCustomerId,
          input.stripeSubscriptionId ?? null,
          customerEmail,
          planTier,
          input.billingCycle ?? null,
          decision.matchedTenantId,
          decision.matchKind,
        ]
      );
      await client.query(
        `INSERT INTO stripe_provisioned_sessions (checkout_session_id, tenant_id, outcome)
         VALUES ($1, $2, 'pending_claim')`,
        [checkoutSessionId, decision.matchedTenantId]
      );
      await client.query("COMMIT");
      pendingNotify = {
        matchedTenantId: decision.matchedTenantId,
        email: customerEmail,
        claimId: claim.rows[0].id as string,
      };
    } else {
      // create_tenant
      const created = await createTenantWithSetupEmail(
        client,
        input,
        planTier,
        customerEmail
      );
      await client.query(
        `INSERT INTO stripe_provisioned_sessions (checkout_session_id, tenant_id, outcome)
         VALUES ($1, $2, 'created')`,
        [checkoutSessionId, created.tenantId]
      );
      await client.query("COMMIT");
      setupEmailPayload = created;
    }
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  if (setupEmailPayload) {
    await sendEmail({
      to: setupEmailPayload.email,
      subject: setupEmailPayload.subject,
      html: setupEmailPayload.html,
      from: "SoloHub <hello@solohub.nl>",
    });
    return {
      ok: true,
      created: true,
      tenantId: setupEmailPayload.tenantId,
      outcome: "created",
    };
  }

  if (pendingNotify) {
    const appUrl = (
      process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://solohub.nl"
    ).replace(/\/$/, "");
    void sendWhatsAppNotification(
      `⚠️ Stripe pending claim\n` +
        `email: ${pendingNotify.email}\n` +
        `matched tenant: ${pendingNotify.matchedTenantId}\n` +
        `claim: ${pendingNotify.claimId}\n` +
        `session: ${checkoutSessionId}`
    ).catch(() => undefined);

    // Notify the matched salon owner to log in and link billing.
    const owner = await pool.query(
      `SELECT owner_email, name FROM tenants WHERE id = $1`,
      [pendingNotify.matchedTenantId]
    );
    const ownerEmail = owner.rows[0]?.owner_email as string | undefined;
    if (ownerEmail) {
      await sendEmail({
        to: ownerEmail,
        subject: "A SoloHub payment needs to be linked to your account",
        html: `<p>Someone paid for a SoloHub subscription using an email associated with <strong>${owner.rows[0].name}</strong>.</p>
<p>We did <em>not</em> attach it automatically. Please log in and open Billing to link the pending payment, or contact support.</p>
<p><a href="${appUrl}/settings/billing">Open billing settings</a></p>`,
        from: "SoloHub <hello@solohub.nl>",
      });
      await pool.query(
        `UPDATE stripe_pending_claims
         SET notified_owner_at = NOW(), notified_ops_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [pendingNotify.claimId]
      );
    }

    return {
      ok: true,
      created: false,
      tenantId: null,
      outcome: "pending_claim",
    };
  }

  return { ok: true, created: false, tenantId: null, outcome: "noop" };
}

/**
 * Owner links a pending claim to their own tenant (session-bound).
 */
export async function linkPendingClaim(input: {
  claimId: string;
  tenantId: string;
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const claim = await client.query(
      `SELECT * FROM stripe_pending_claims WHERE id = $1 FOR UPDATE`,
      [input.claimId]
    );
    const row = claim.rows[0] as
      | {
          status: string;
          matched_tenant_id: string | null;
          stripe_customer_id: string;
          stripe_subscription_id: string | null;
          plan: string | null;
        }
      | undefined;
    if (!row || row.status !== "pending") {
      await client.query("ROLLBACK");
      return { ok: false, reason: "not_found" };
    }
    if (row.matched_tenant_id && row.matched_tenant_id !== input.tenantId) {
      await client.query("ROLLBACK");
      return { ok: false, reason: "forbidden" };
    }

    const planTier =
      row.plan === "hub" || row.plan === "agency" || row.plan === "solo"
        ? row.plan
        : "solo";

    await attachStripeToTenant(
      client,
      input.tenantId,
      {
        checkoutSessionId: "link",
        stripeCustomerId: row.stripe_customer_id,
        customerEmail: "",
        stripeSubscriptionId: row.stripe_subscription_id,
      },
      planTier
    );

    await client.query(
      `UPDATE stripe_pending_claims
       SET status = 'linked',
           linked_at = NOW(),
           linked_by_tenant_id = $2,
           updated_at = NOW()
       WHERE id = $1`,
      [input.claimId, input.tenantId]
    );
    await client.query("COMMIT");
    return { ok: true };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
