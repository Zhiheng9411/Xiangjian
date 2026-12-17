CREATE TABLE IF NOT EXISTS write_rate_limits (
  bucket text NOT NULL CHECK(bucket ~ '^[a-z0-9-]{1,50}:(global|[a-f0-9]{64})$'),
  window_start bigint NOT NULL,
  hits integer NOT NULL CHECK(hits BETWEEN 1 AND 100000),
  expires_epoch bigint NOT NULL CHECK(expires_epoch > window_start),
  PRIMARY KEY(bucket,window_start)
);
CREATE INDEX IF NOT EXISTS write_rate_limits_expiry_idx ON write_rate_limits(expires_epoch);
CREATE TABLE IF NOT EXISTS write_rate_limit_maintenance (
  id boolean PRIMARY KEY DEFAULT true CHECK(id),
  last_pruned_at timestamptz NOT NULL DEFAULT '2000-01-01T00:00:00Z'
);
INSERT INTO write_rate_limit_maintenance(id) VALUES (true) ON CONFLICT DO NOTHING;
