BEGIN;

ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS birthday date,
  ADD COLUMN IF NOT EXISTS client_info text;

ALTER TABLE client_notes
  ADD COLUMN IF NOT EXISTS pinned boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'clients_client_info_len'
  ) THEN
    ALTER TABLE clients
      ADD CONSTRAINT clients_client_info_len
      CHECK (client_info IS NULL OR char_length(client_info) BETWEEN 1 AND 280);
  END IF;
END $$;

COMMIT;
