-- Existing values and rows are preserved. If a database already contains
-- duplicate VINs within an account, the migration fails without changing data.
CREATE UNIQUE INDEX IF NOT EXISTS vehicle_owner_normalized_vin
ON vehicles ("userId", upper(regexp_replace(vin, '[[:space:]]', '', 'g')))
WHERE upper(regexp_replace(vin, '[[:space:]]', '', 'g')) <> '';
