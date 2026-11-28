-- 0091_comment_suggestions_reactions.sql
-- suggestion: a root comment may propose replacement text for its anchored
-- passage (a GitHub-style suggested change); an editor applies it in one click.
-- suggestion_applied_at/_by record that it was applied (the thread resolves).
-- A root with NULL anchors is now valid too: a page-level discussion, created
-- only when the caller asks for one explicitly (page_level: true).
ALTER TABLE comments ADD COLUMN suggestion TEXT;
ALTER TABLE comments ADD COLUMN suggestion_applied_at TEXT;
ALTER TABLE comments ADD COLUMN suggestion_applied_by BIGINT REFERENCES users(id);

-- Emoji reactions on any comment: one row per (comment, user, emoji).
CREATE TABLE comment_reactions (
  comment_id BIGINT NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji      TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT tela_now(),
  PRIMARY KEY (comment_id, user_id, emoji)
);
