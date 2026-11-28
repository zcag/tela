-- 0090_atlas_runs_account.sql: the account a run is billed to, stamped from the
-- project's owner when the run is queued. Monthly Atlas usage (runs, minutes,
-- embed tokens) counts by this, so transferring a project moves its future
-- runs to the new owner but leaves this month's past runs with the old one.
-- NULL (rows inserted by hand) falls back to the project's current owner.
ALTER TABLE atlas_runs ADD COLUMN account_kind TEXT;
ALTER TABLE atlas_runs ADD COLUMN account_id BIGINT;

UPDATE atlas_runs r
   SET account_kind = p.owner_kind, account_id = p.owner_id
  FROM atlas_sources s JOIN atlas_projects p ON p.id = s.project_id
 WHERE s.id = r.source_id;
