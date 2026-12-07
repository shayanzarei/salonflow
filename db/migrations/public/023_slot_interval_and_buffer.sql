-- 023_slot_interval_and_buffer.sql
-- Start-time grid for a salon, and a per-service gap after each appointment.
--
-- slot_interval_mins NULL means "step by the service duration" (the old grid).
-- Existing salons and new rows default to 15 so a 60-minute service can start
-- at 9:15 and 9:30, not only on the hour.
-- buffer_after_mins is blocked in the calendar for cleaning or prep. It is
-- not stored on the booking. The GiST exclusion constraint still covers the
-- appointment itself; the buffer is enforced in application conflict checks.

BEGIN;

ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS slot_interval_mins INTEGER;

ALTER TABLE tenants
  DROP CONSTRAINT IF EXISTS tenants_slot_interval_mins_check;

ALTER TABLE tenants
  ADD CONSTRAINT tenants_slot_interval_mins_check
  CHECK (
    slot_interval_mins IS NULL
    OR slot_interval_mins IN (5, 10, 15, 20, 30, 60)
  );

UPDATE tenants
   SET slot_interval_mins = 15
 WHERE slot_interval_mins IS NULL;

ALTER TABLE tenants
  ALTER COLUMN slot_interval_mins SET DEFAULT 15;

ALTER TABLE services
  ADD COLUMN IF NOT EXISTS buffer_after_mins INTEGER NOT NULL DEFAULT 0;

ALTER TABLE services
  DROP CONSTRAINT IF EXISTS services_buffer_after_mins_check;

ALTER TABLE services
  ADD CONSTRAINT services_buffer_after_mins_check
  CHECK (buffer_after_mins BETWEEN 0 AND 120);

COMMIT;
