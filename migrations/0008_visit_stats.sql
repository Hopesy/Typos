-- Daily totals only. No URLs, client identifiers or addresses are recorded.
CREATE TABLE IF NOT EXISTS visit_stats (
  day TEXT PRIMARY KEY,
  views INTEGER NOT NULL DEFAULT 0,
  browsers INTEGER NOT NULL DEFAULT 0,
  moments INTEGER NOT NULL DEFAULT 0
);
