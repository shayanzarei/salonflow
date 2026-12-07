-- BW-18: one client record per business, plus notes on that client.
-- Bookings keep client_name / client_email / client_phone as the snapshot
-- entered at booking time. client_id points at the living record.
--
-- Backfill is idempotent: every insert and link is guarded so running
-- these statements again does not create a second client for the same
-- email, phone, or booking.

BEGIN;

CREATE TABLE IF NOT EXISTS clients (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  email      TEXT,
  phone      TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS clients_tenant_email_active_uidx
  ON clients (tenant_id, lower(email))
  WHERE email IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS clients_tenant_name_idx
  ON clients (tenant_id, lower(name));

CREATE INDEX IF NOT EXISTS clients_tenant_phone_idx
  ON clients (tenant_id, phone);

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS client_id UUID REFERENCES clients(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS bookings_client_id_idx ON bookings (client_id);

CREATE TABLE IF NOT EXISTS client_notes (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  client_id       UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  booking_id      UUID REFERENCES bookings(id) ON DELETE SET NULL,
  service_id      UUID REFERENCES services(id) ON DELETE SET NULL,
  author_staff_id UUID REFERENCES staff(id) ON DELETE SET NULL,
  body            TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 5000),
  type            TEXT NOT NULL DEFAULT 'note',
  data            JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS client_notes_client_created_idx
  ON client_notes (tenant_id, client_id, created_at DESC);

-- Same rules as lib/phone.ts normalizePhoneInput: trim, drop space/paren/
-- hyphen, turn a leading 00 into +.
CREATE OR REPLACE FUNCTION pg_temp.bw18_norm_phone(raw text) RETURNS text
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  n text;
BEGIN
  IF raw IS NULL THEN
    RETURN NULL;
  END IF;
  n := btrim(raw);
  IF n = '' THEN
    RETURN NULL;
  END IF;
  n := regexp_replace(n, '[\s()-]', '', 'g');
  IF n LIKE '00%' THEN
    n := '+' || substring(n FROM 3);
  END IF;
  IF n = '' THEN
    RETURN NULL;
  END IF;
  RETURN n;
END;
$$;

DO $$
DECLARE
  email_inserted int := 0;
  email_linked int := 0;
  phone_inserted int := 0;
  phone_linked int := 0;
  lone_inserted int := 0;
BEGIN
  INSERT INTO clients (tenant_id, name, email, phone)
  SELECT DISTINCT ON (b.tenant_id, lower(btrim(b.client_email)))
    b.tenant_id,
    COALESCE(NULLIF(btrim(b.client_name), ''), 'Client'),
    btrim(b.client_email),
    pg_temp.bw18_norm_phone(b.client_phone)
  FROM bookings b
  WHERE btrim(coalesce(b.client_email, '')) <> ''
    AND NOT EXISTS (
      SELECT 1 FROM clients c
      WHERE c.tenant_id = b.tenant_id
        AND c.deleted_at IS NULL
        AND c.email IS NOT NULL
        AND lower(c.email) = lower(btrim(b.client_email))
    )
  ORDER BY
    b.tenant_id,
    lower(btrim(b.client_email)),
    b.booking_start_utc DESC NULLS LAST,
    b.created_at DESC;
  GET DIAGNOSTICS email_inserted = ROW_COUNT;

  UPDATE bookings b
  SET client_id = c.id
  FROM clients c
  WHERE b.client_id IS NULL
    AND b.tenant_id = c.tenant_id
    AND c.deleted_at IS NULL
    AND c.email IS NOT NULL
    AND btrim(coalesce(b.client_email, '')) <> ''
    AND lower(btrim(b.client_email)) = lower(c.email);
  GET DIAGNOSTICS email_linked = ROW_COUNT;

  INSERT INTO clients (tenant_id, name, email, phone)
  SELECT DISTINCT ON (b.tenant_id, pg_temp.bw18_norm_phone(b.client_phone))
    b.tenant_id,
    COALESCE(NULLIF(btrim(b.client_name), ''), 'Client'),
    NULL,
    pg_temp.bw18_norm_phone(b.client_phone)
  FROM bookings b
  WHERE b.client_id IS NULL
    AND btrim(coalesce(b.client_email, '')) = ''
    AND pg_temp.bw18_norm_phone(b.client_phone) IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM clients c
      WHERE c.tenant_id = b.tenant_id
        AND c.deleted_at IS NULL
        AND c.email IS NULL
        AND c.phone = pg_temp.bw18_norm_phone(b.client_phone)
    )
  ORDER BY
    b.tenant_id,
    pg_temp.bw18_norm_phone(b.client_phone),
    b.booking_start_utc DESC NULLS LAST,
    b.created_at DESC;
  GET DIAGNOSTICS phone_inserted = ROW_COUNT;

  UPDATE bookings b
  SET client_id = c.id
  FROM clients c
  WHERE b.client_id IS NULL
    AND b.tenant_id = c.tenant_id
    AND c.deleted_at IS NULL
    AND c.email IS NULL
    AND c.phone IS NOT NULL
    AND btrim(coalesce(b.client_email, '')) = ''
    AND pg_temp.bw18_norm_phone(b.client_phone) = c.phone;
  GET DIAGNOSTICS phone_linked = ROW_COUNT;

  CREATE TEMP TABLE bw18_lone (
    booking_id uuid PRIMARY KEY,
    client_id uuid NOT NULL
  ) ON COMMIT DROP;

  INSERT INTO bw18_lone (booking_id, client_id)
  SELECT b.id, gen_random_uuid()
  FROM bookings b
  WHERE b.client_id IS NULL
    AND btrim(coalesce(b.client_email, '')) = ''
    AND pg_temp.bw18_norm_phone(b.client_phone) IS NULL;

  INSERT INTO clients (id, tenant_id, name, email, phone)
  SELECT l.client_id, b.tenant_id, COALESCE(NULLIF(btrim(b.client_name), ''), 'Client'), NULL, NULL
  FROM bw18_lone l
  JOIN bookings b ON b.id = l.booking_id;
  GET DIAGNOSTICS lone_inserted = ROW_COUNT;

  UPDATE bookings b
  SET client_id = l.client_id
  FROM bw18_lone l
  WHERE b.id = l.booking_id
    AND b.client_id IS NULL;

  RAISE NOTICE 'BW-18 backfill email_clients=% email_bookings=% phone_clients=% phone_bookings=% lone_clients=%',
    email_inserted, email_linked, phone_inserted, phone_linked, lone_inserted;
END $$;

COMMIT;
