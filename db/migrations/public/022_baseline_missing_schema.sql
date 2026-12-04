-- 022_baseline_missing_schema.sql
-- ─────────────────────────────────────────────────────────────────────────────
-- Baseline catch-up: tables/columns present in the working local DB but never
-- captured in migrations 001–021. Idempotent — safe to re-run.
--
-- New tables:
--   reviews, gallery_items, service_categories, service_staff,
--   notifications, notification_recipients,
--   subscription_packages, package_entitlements, tenant_entitlement_overrides,
--   staff_activity
--
-- Drifted columns on existing tables:
--   bookings reminder/review/cancellation fields
--   services category / active / draft flags
--   staff portal + profile fields
--   tenants auth, branding, website lifecycle, owner profile fields
-- ─────────────────────────────────────────────────────────────────────────────

BEGIN;

-- ── tenants: columns missing from 001–021 ───────────────────────────────────
ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS password_hash               TEXT,
  ADD COLUMN IF NOT EXISTS is_admin                    BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS tagline                     TEXT,
  ADD COLUMN IF NOT EXISTS about                       TEXT,
  ADD COLUMN IF NOT EXISTS address                     TEXT,
  ADD COLUMN IF NOT EXISTS hours                       TEXT,
  ADD COLUMN IF NOT EXISTS hero_image_url              TEXT,
  ADD COLUMN IF NOT EXISTS phone                       TEXT,
  ADD COLUMN IF NOT EXISTS social_instagram            TEXT,
  ADD COLUMN IF NOT EXISTS social_facebook             TEXT,
  ADD COLUMN IF NOT EXISTS social_tiktok               TEXT,
  ADD COLUMN IF NOT EXISTS social_youtube              TEXT,
  ADD COLUMN IF NOT EXISTS website_template            TEXT NOT NULL DEFAULT 'signature',
  ADD COLUMN IF NOT EXISTS business_started_at         DATE,
  ADD COLUMN IF NOT EXISTS tenant_status               TEXT NOT NULL DEFAULT 'trial',
  ADD COLUMN IF NOT EXISTS website_status              TEXT NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS trial_started_at            TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS trial_ends_at               TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS website_review_submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS website_published_at        TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS website_review_note         TEXT,
  ADD COLUMN IF NOT EXISTS owner_first_name            TEXT,
  ADD COLUMN IF NOT EXISTS owner_last_name             TEXT,
  ADD COLUMN IF NOT EXISTS owner_role                  TEXT;

-- Match live default (001_init used 'solo'; app uses starter/hub/pro packages).
ALTER TABLE tenants
  ALTER COLUMN plan_tier SET DEFAULT 'starter';

-- ── staff: portal + profile fields ─────────────────────────────────────────
ALTER TABLE staff
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS bio           TEXT,
  ADD COLUMN IF NOT EXISTS avatar_color  TEXT,
  ADD COLUMN IF NOT EXISTS phone         TEXT;

-- ── bookings: reminders, cancellation, reviews ──────────────────────────────
ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS reminder_24h_sent    BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS reminder_2h_sent     BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS reminder_48h_sent    BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS cancellation_token   UUID DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS review_token         UUID DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS review_sent          BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS review_requested_at  TIMESTAMPTZ;

-- ── services: legacy category text + active/draft (category_id after table) ─
ALTER TABLE services
  ADD COLUMN IF NOT EXISTS category  TEXT DEFAULT 'Other',
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS is_draft  BOOLEAN NOT NULL DEFAULT false;

-- ── feature_flags: unique (tenant_id, feature) present in live DB ───────────
CREATE UNIQUE INDEX IF NOT EXISTS feature_flags_tenant_feature_uidx
  ON feature_flags (tenant_id, feature);

-- ── service_categories ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS service_categories (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  description TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ DEFAULT now(),
  UNIQUE (tenant_id, name)
);

ALTER TABLE services
  ADD COLUMN IF NOT EXISTS category_id UUID;

DO $$
BEGIN
  ALTER TABLE services
    ADD CONSTRAINT services_category_id_fkey
    FOREIGN KEY (category_id) REFERENCES service_categories(id) ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- ── service_staff (many-to-many) ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS service_staff (
  service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  staff_id   UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  tenant_id  UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  PRIMARY KEY (service_id, staff_id)
);

CREATE INDEX IF NOT EXISTS idx_service_staff_tenant
  ON service_staff (tenant_id);

-- ── reviews ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reviews (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  client_name TEXT NOT NULL,
  rating      INTEGER NOT NULL,
  comment     TEXT NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT now(),
  service_id  UUID REFERENCES services(id) ON DELETE SET NULL,
  CONSTRAINT reviews_rating_check CHECK (rating >= 1 AND rating <= 5)
);

-- ── gallery_items ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS gallery_items (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  before_url TEXT NOT NULL,
  after_url  TEXT NOT NULL,
  caption    TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ── notifications + recipients ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notifications (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  title      TEXT NOT NULL,
  message    TEXT NOT NULL,
  link_url   TEXT,
  data_json  JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_tenant_created
  ON notifications (tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS notification_recipients (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  recipient_role  TEXT NOT NULL,
  recipient_id    UUID NOT NULL,
  read_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT notification_recipients_recipient_role_check
    CHECK (recipient_role = ANY (ARRAY['owner'::text, 'staff'::text])),
  UNIQUE (notification_id, recipient_role, recipient_id)
);

CREATE INDEX IF NOT EXISTS idx_notification_recipients_lookup
  ON notification_recipients (tenant_id, recipient_role, recipient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notification_recipients_unread
  ON notification_recipients (tenant_id, recipient_role, recipient_id)
  WHERE (read_at IS NULL);

-- ── subscription packages + entitlements ────────────────────────────────────
CREATE TABLE IF NOT EXISTS subscription_packages (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  subtitle      TEXT NOT NULL,
  monthly_price INTEGER NOT NULL,
  annual_price  INTEGER NOT NULL,
  featured      BOOLEAN NOT NULL DEFAULT false,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  is_active     BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS package_entitlements (
  package_id    TEXT NOT NULL REFERENCES subscription_packages(id) ON DELETE CASCADE,
  key           TEXT NOT NULL,
  value_type    TEXT NOT NULL,
  boolean_value BOOLEAN,
  numeric_value INTEGER,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (package_id, key),
  CONSTRAINT package_entitlements_value_type_check
    CHECK (value_type = ANY (ARRAY['boolean'::text, 'limit'::text]))
);

CREATE TABLE IF NOT EXISTS tenant_entitlement_overrides (
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  key           TEXT NOT NULL,
  value_type    TEXT NOT NULL,
  boolean_value BOOLEAN,
  numeric_value INTEGER,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, key),
  CONSTRAINT tenant_entitlement_overrides_value_type_check
    CHECK (value_type = ANY (ARRAY['boolean'::text, 'limit'::text]))
);

-- ── staff_activity ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS staff_activity (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id   UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  action     TEXT NOT NULL,
  device     TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

COMMIT;
