-- 0095_username_aliases.sql: usernames can be changed. Every username a user
-- gives up stays theirs as an alias: public URLs, poll votes, comment mentions
-- and login still resolve it to them, and nobody else can take it.
CREATE TABLE username_aliases (
  handle      TEXT PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT tela_now()
);
-- Not unique on LOWER: one legacy pair of usernames differs only in case, and
-- both may end up here. New usernames are checked case-insensitively instead.
CREATE INDEX idx_username_aliases_lower ON username_aliases (LOWER(handle));
CREATE INDEX idx_username_aliases_user ON username_aliases (user_id);

ALTER TABLE users ADD COLUMN username_changed_at TEXT;
