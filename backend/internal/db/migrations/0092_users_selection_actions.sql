-- 0092_users_selection_actions.sql: the floating actions (Comment, Suggest
-- edit, Copy link, Ask) shown when you select text while reading a page.
-- Per account, on by default; off keeps Ctrl/Cmd+Alt+M and the header button.
ALTER TABLE users ADD COLUMN show_selection_actions INTEGER NOT NULL DEFAULT 1;
