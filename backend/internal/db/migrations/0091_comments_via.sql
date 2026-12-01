-- 0091_comments_via.sql: who wrote a comment, as the thread shows it. 'agent'
-- when it came in over an API key (MCP or a PAT), NULL for a person in the app,
-- so a human reading a thread can tell an agent's note from a colleague's.
ALTER TABLE comments ADD COLUMN via TEXT;
