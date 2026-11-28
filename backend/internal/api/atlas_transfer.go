package api

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/zcag/tela/backend/internal/auth"
)

// Atlas project ownership transfer: moves a project between a user and an org
// (or between two orgs) in place. Only owner_kind/owner_id change; sources,
// runs, the page map and the output destination stay, so the next run updates
// the same pages instead of publishing a second copy.

type transferAtlasProjectRequest struct {
	// OrgID is the target org; null moves the project to the caller personally.
	OrgID *int64 `json:"org_id"`
	// MoveOutputSpace also transfers the output space, through the space
	// transfer and its rules (the caller must own the space).
	MoveOutputSpace bool `json:"move_output_space"`
}

// TransferAtlasProject: POST /api/atlas/projects/{id}/transfer.
func (s *Server) TransferAtlasProject(w http.ResponseWriter, r *http.Request) {
	projectID, ok := parseIDParam(w, r, "id")
	if !ok {
		return
	}
	u, ok := requireUser(w, r)
	if !ok {
		return
	}
	var req transferAtlasProjectRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "could not parse request body")
		return
	}
	k, _ := auth.APIKeyFromContext(r.Context())
	if ae := s.transferAtlasProjectCore(r.Context(), u, k, projectID, req); ae != nil {
		writeError(w, ae.Status, ae.Code, ae.Message)
		return
	}
	d, err := s.loadProjectDTO(r.Context(), projectID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "load project failed")
		return
	}
	d.CanManage = s.atlasOwnerManageErr(r.Context(), u, d.Owner.Kind, d.Owner.ID) == nil
	d.ScheduledAllowed = s.scheduledAtlasAllowed(r.Context(), account{Kind: d.Owner.Kind, ID: d.Owner.ID})
	writeJSON(w, http.StatusOK, map[string]any{"project": d})
}

// transferAtlasProjectCore requires the caller to manage the project now AND to
// pass, for the target owner, the same gate creating a project there uses
// (atlasOwnerManageErr: an org admin today, or the caller for personal), so a
// transfer never hands a project to an owner the caller couldn't create it under.
func (s *Server) transferAtlasProjectCore(ctx context.Context, u *auth.User, k *auth.APIKey, projectID int64, req transferAtlasProjectRequest) *apiErr {
	if ae := s.atlasProjectManageErr(ctx, u, projectID); ae != nil {
		return ae
	}
	proj, err := loadAtlasProject(ctx, s.DB, projectID)
	if err != nil {
		return &apiErr{http.StatusInternalServerError, "internal", "load project failed"}
	}
	target := account{Kind: accountUser, ID: u.ID}
	if req.OrgID != nil {
		target = account{Kind: accountOrg, ID: *req.OrgID}
	}
	if ae := s.atlasOwnerManageErr(ctx, u, target.Kind, target.ID); ae != nil {
		return &apiErr{http.StatusForbidden, "forbidden", "you can only transfer a project to an owner you could create it under"}
	}
	sameOwner := proj.OwnerKind == target.Kind && proj.OwnerID == target.ID

	if !sameOwner {
		if ae := s.atlasTransferPreflight(ctx, u, projectID, proj, target); ae != nil {
			return ae
		}
	}
	if req.MoveOutputSpace && proj.OutputSpaceID != nil {
		if ae := s.moveOutputSpace(ctx, u, k, *proj.OutputSpaceID, req.OrgID); ae != nil {
			return ae
		}
	}
	if sameOwner {
		return nil
	}
	if _, err := s.DB.ExecContext(ctx,
		`UPDATE atlas_projects SET owner_kind=$1, owner_id=$2 WHERE id=$3`,
		target.Kind, target.ID, projectID); err != nil {
		return &apiErr{http.StatusInternalServerError, "internal", "transfer project failed"}
	}
	writeAudit(ctx, s.DB, &u.ID, "atlas.project.transfer", "atlas_project", projectID,
		fmt.Sprintf("%s:%d -> %s:%d", proj.OwnerKind, proj.OwnerID, target.Kind, target.ID))
	return nil
}

// atlasTransferPreflight refuses a transfer that leaves the project in a state
// the target owner couldn't have set up: a run in flight, a credential it may
// not use, more sources than its plan allows, or a cadence it can't pay for.
func (s *Server) atlasTransferPreflight(ctx context.Context, u *auth.User, projectID int64, proj atlasProject, target account) *apiErr {
	var active int
	if err := s.DB.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM atlas_runs r JOIN atlas_sources src ON src.id = r.source_id
		  WHERE src.project_id = $1 AND r.status IN ('pending','running')`, projectID).Scan(&active); err != nil {
		return &apiErr{http.StatusInternalServerError, "internal", "lookup runs failed"}
	}
	if active > 0 {
		return &apiErr{http.StatusConflict, "run_active", "wait for the project's runs to finish before transferring it"}
	}

	rows, err := s.DB.QueryContext(ctx,
		`SELECT name, location, cred_id FROM atlas_sources WHERE project_id = $1 ORDER BY id`, projectID)
	if err != nil {
		return &apiErr{http.StatusInternalServerError, "internal", "lookup sources failed"}
	}
	type src struct {
		label  string
		credID sql.NullInt64
	}
	var sources []src
	for rows.Next() {
		var name, location string
		var c src
		if err := rows.Scan(&name, &location, &c.credID); err != nil {
			rows.Close()
			return &apiErr{http.StatusInternalServerError, "internal", "scan sources failed"}
		}
		c.label = name
		if c.label == "" {
			c.label = location
		}
		sources = append(sources, c)
	}
	rows.Close()
	for _, c := range sources {
		if c.credID.Valid && s.atlasCredBindable(ctx, c.credID.Int64, target.Kind, target.ID, u.ID) != nil {
			return &apiErr{http.StatusConflict, "credential_not_transferable",
				fmt.Sprintf("source %q uses a credential the new owner can't use: bind it to one of yours or the org's first", c.label)}
		}
	}
	if ae := s.checkAtlasSourceQuotaN(ctx, target, int64(len(sources))); ae != nil {
		return ae
	}
	return s.checkCadenceAffordable(ctx, target, proj.Cadence)
}

// moveOutputSpace transfers the output space alongside the project, skipping a
// space that already belongs where it's going.
func (s *Server) moveOutputSpace(ctx context.Context, u *auth.User, k *auth.APIKey, spaceID int64, targetOrgID *int64) *apiErr {
	var cur sql.NullInt64
	if err := s.DB.QueryRowContext(ctx, `SELECT org_id FROM spaces WHERE id = $1`, spaceID).Scan(&cur); err != nil {
		return &apiErr{http.StatusInternalServerError, "internal", "lookup output space failed"}
	}
	if (targetOrgID == nil && !cur.Valid) || (targetOrgID != nil && cur.Valid && cur.Int64 == *targetOrgID) {
		return nil
	}
	_, ae := s.transferSpaceCore(ctx, u, k, spaceID, targetOrgID)
	return ae
}
