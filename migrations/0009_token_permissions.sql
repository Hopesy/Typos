-- Older installations may have registered 0001 without the token table.
CREATE TABLE IF NOT EXISTS api_tokens (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  token_prefix TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_used_at TEXT,
  expires_at TEXT,
  is_active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_api_tokens_hash ON api_tokens(token_hash);

ALTER TABLE api_tokens ADD COLUMN scopes TEXT NOT NULL DEFAULT '[]';
ALTER TABLE api_tokens ADD COLUMN post_range TEXT NOT NULL DEFAULT 'own' CHECK (post_range IN ('all', 'own'));
ALTER TABLE api_tokens ADD COLUMN rate_limit INTEGER NOT NULL DEFAULT 60 CHECK (rate_limit BETWEEN 1 AND 600);
ALTER TABLE api_tokens ADD COLUMN is_legacy INTEGER NOT NULL DEFAULT 0;
ALTER TABLE api_tokens ADD COLUMN minute_bucket INTEGER;
ALTER TABLE api_tokens ADD COLUMN minute_count INTEGER NOT NULL DEFAULT 0;

UPDATE api_tokens SET scopes = '["posts:create","posts:update","posts:publish"]',
  post_range = 'all', is_legacy = 1;

ALTER TABLE posts ADD COLUMN creator_token_id TEXT;

CREATE TRIGGER posts_cleanup_comments AFTER DELETE ON posts
BEGIN
  DELETE FROM comments WHERE slug = OLD.slug;
END;

CREATE TABLE api_usage (
  token_id TEXT NOT NULL,
  day TEXT NOT NULL,
  operation TEXT NOT NULL,
  status INTEGER NOT NULL,
  calls INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (token_id, day, operation, status)
);
CREATE INDEX idx_api_usage_day ON api_usage(day);

CREATE TABLE api_events (
  id INTEGER PRIMARY KEY,
  token_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  target TEXT,
  status INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_api_events_token ON api_events(token_id, id DESC);
CREATE INDEX idx_api_events_time ON api_events(created_at);
