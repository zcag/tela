-- One queued-or-running run per source, enforced by the database. StartRun and
-- StartDelta check first, but two starts landing together both passed the check.
UPDATE atlas_runs r SET status = 'canceled', err = 'duplicate active run', finished_at = tela_now()
 WHERE r.status IN ('pending', 'running')
   AND EXISTS (SELECT 1 FROM atlas_runs o
                WHERE o.source_id = r.source_id AND o.status IN ('pending', 'running') AND o.id < r.id);

CREATE UNIQUE INDEX atlas_runs_one_active ON atlas_runs (source_id) WHERE status IN ('pending', 'running');
