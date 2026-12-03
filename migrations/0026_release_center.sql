ALTER TABLE native_push_tokens ADD COLUMN IF NOT EXISTS release_device jsonb;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS app_releases (
  id text PRIMARY KEY,
  details jsonb NOT NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS app_release_deliveries (
  release_id text NOT NULL REFERENCES app_releases(id) ON DELETE CASCADE,
  token text NOT NULL REFERENCES native_push_tokens(token) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'claimed',
  PRIMARY KEY (release_id, token)
);
