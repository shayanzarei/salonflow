-- Pending Stripe subscription claims: paid checkout email matched an existing
-- owner/staff account, so we do NOT auto-attach. Ops + the existing owner
-- must link explicitly via requireOwnerTenant().
--
-- Also records which checkout sessions have already been provisioned so the
-- webhook and success-page fallback cannot create two tenants for one payment.

CREATE TABLE IF NOT EXISTS stripe_pending_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  checkout_session_id TEXT NOT NULL,
  stripe_customer_id TEXT NOT NULL,
  stripe_subscription_id TEXT,
  customer_email TEXT NOT NULL,
  plan TEXT,
  billing_cycle TEXT,
  matched_tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
  match_kind TEXT NOT NULL CHECK (match_kind IN ('owner_email', 'staff_email')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'linked', 'dismissed')),
  linked_at TIMESTAMPTZ,
  linked_by_tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
  notified_owner_at TIMESTAMPTZ,
  notified_ops_at TIMESTAMPTZ,
  UNIQUE (checkout_session_id)
);

CREATE INDEX IF NOT EXISTS stripe_pending_claims_status_idx
  ON stripe_pending_claims (status, created_at DESC);

CREATE TABLE IF NOT EXISTS stripe_provisioned_sessions (
  checkout_session_id TEXT PRIMARY KEY,
  tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
  outcome TEXT NOT NULL
    CHECK (outcome IN ('created', 'attached', 'pending_claim', 'noop')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
