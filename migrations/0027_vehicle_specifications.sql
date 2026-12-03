ALTER TABLE vehicles
  ADD COLUMN IF NOT EXISTS generation text,
  ADD COLUMN IF NOT EXISTS transmission text,
  ADD COLUMN IF NOT EXISTS power_kw integer;
