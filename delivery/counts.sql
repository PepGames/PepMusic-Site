-- Separate from local preview totals. No listener identifier is recorded.
CREATE TABLE IF NOT EXISTS play_counts (
  track TEXT NOT NULL,
  day TEXT NOT NULL,
  plays INTEGER NOT NULL CHECK (plays > 0),
  PRIMARY KEY (track, day)
) STRICT, WITHOUT ROWID;

-- A short-lived random nonce prevents the same report being counted twice.
-- It has no link to a track, session or IP address.
CREATE TABLE IF NOT EXISTS spent_receipts (
  nonce TEXT PRIMARY KEY,
  expires INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS receipt_expiry ON spent_receipts(expires);
