-- Was #84's 0038, renumbered after #79 took 0038 (2026-12-19). IF NOT EXISTS: develop already has the
-- column from that old 0038, and production may too — the migration must be a no-op there, not an error.
ALTER TABLE "studio_settings" ADD COLUMN IF NOT EXISTS "quote_place_settings" boolean DEFAULT true NOT NULL;
