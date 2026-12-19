package api

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/zcag/tela/backend/internal/auth"
)

func TestPatchAtlasProject_RejectedPatchSavesNothing(t *testing.T) {
	ts, d := newWiredServer(t)
	alice := seedUser(t, d, "alice", "alicepw12", false)
	space := seedSpace(t, d, "Out", "out", alice)
	parent := seedPage(t, d, space, "Parent")
	ca := loginClient(t, ts, "alice", "alicepw12")

	st, resp := atlasReq(t, ca, "POST", ts.URL+"/api/atlas/projects",
		fmt.Sprintf(`{"name":"Before","owner_kind":"user","owner_id":%d}`, alice))
	if st != http.StatusCreated {
		t.Fatalf("create project: %d %s", st, resp)
	}
	var created struct {
		Project struct{ ID int64 } `json:"project"`
	}
	_ = json.Unmarshal([]byte(resp), &created)
	url := fmt.Sprintf("%s/api/atlas/projects/%d", ts.URL, created.Project.ID)

	if st, rb := atlasReq(t, ca, "PATCH", url, `{"name":"After","cadence":"fortnightly"}`); st != http.StatusBadRequest {
		t.Fatalf("invalid cadence: want 400, got %d %s", st, rb)
	}
	var name string
	_ = d.QueryRow(`SELECT name FROM atlas_projects WHERE id = $1`, created.Project.ID).Scan(&name)
	if name != "Before" {
		t.Fatalf("rejected PATCH saved the name: %q", name)
	}

	body := fmt.Sprintf(`{"output":{"space_id":%d,"parent_page_id":%d}}`, space, parent)
	if st, rb := atlasReq(t, ca, "PATCH", url, body); st != http.StatusOK {
		t.Fatalf("patch output: %d %s", st, rb)
	}
	if st, rb := atlasReq(t, ca, "PATCH", url, `{"name":"After","auto_update":true}`); st != http.StatusOK {
		t.Fatalf("patch name: %d %s", st, rb)
	}
	var outSpace, outParent int64
	var autoUpdate int
	_ = d.QueryRow(`SELECT name, output_space_id, output_parent_page_id, auto_update FROM atlas_projects WHERE id = $1`,
		created.Project.ID).Scan(&name, &outSpace, &outParent, &autoUpdate)
	if name != "After" || outSpace != space || outParent != parent || autoUpdate != 1 {
		t.Fatalf("got name=%q space=%d parent=%d auto=%d", name, outSpace, outParent, autoUpdate)
	}
}

func TestUpdateMyProfile_RejectedPatchSavesNothing(t *testing.T) {
	d := newAPITestDB(t)
	srv := New(d)
	uid := seedUser(t, d, "alice", "alicepw12", false)
	u := authUser(uid, "alice", false)

	long := make([]byte, maxBioLen+1)
	for i := range long {
		long[i] = 'x'
	}
	rec := httptest.NewRecorder()
	srv.UpdateMyProfile(rec, userRequest(http.MethodPatch, "/api/users/me",
		fmt.Sprintf(`{"display_name":"Alice A","bio":%q}`, long), u))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("long bio: want 400, got %d", rec.Code)
	}
	var dn string
	_ = d.QueryRow(`SELECT COALESCE(display_name, '') FROM users WHERE id = $1`, uid).Scan(&dn)
	if dn == "Alice A" {
		t.Fatalf("rejected PATCH saved the display name")
	}

	rec = httptest.NewRecorder()
	srv.UpdateMyProfile(rec, userRequest(http.MethodPatch, "/api/users/me",
		`{"display_name":"Alice A","bio":"hi","show_backfill_dot":false}`, u))
	if rec.Code != http.StatusOK {
		t.Fatalf("valid patch: %d %s", rec.Code, rec.Body)
	}
	var bio string
	var dot int
	_ = d.QueryRow(`SELECT display_name, bio, show_backfill_dot FROM users WHERE id = $1`, uid).Scan(&dn, &bio, &dot)
	if dn != "Alice A" || bio != "hi" || dot != 0 {
		t.Fatalf("got display_name=%q bio=%q dot=%d", dn, bio, dot)
	}
}

func TestAtlasRuns_OneActivePerSource(t *testing.T) {
	d := newAPITestDB(t)
	owner := seedUser(t, d, "alice", "alicepw12", false)
	space := seedSpace(t, d, "Repo Docs", "repo-docs", owner)
	pid := seedAtlasProject(t, d, "Repo Docs", accountUser, owner, space, 0)
	src := seedAtlasSource(t, d, pid, "https://example.com/a.git", "a1")

	seedAtlasRun(t, d, src, "pending")
	if _, err := d.Exec(`INSERT INTO atlas_runs (source_id, kind, status) VALUES ($1, 'full', 'running')`, src); !isUniqueConstraintErr(err) {
		t.Fatalf("second active run: want unique violation, got %v", err)
	}
	seedAtlasRun(t, d, src, "done")
	seedAtlasRun(t, d, src, "failed")
}

func TestMCPIdempotent_OrphanedClaimExpires(t *testing.T) {
	ts, d := newWiredServer(t)
	alice := seedUser(t, d, "alice", "alicepw12", false)
	space := seedSpace(t, d, "Docs", "docs", alice)

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	sess := mcpSession(t, ctx, ts, seedReadKey(t, d, alice, auth.ScopeWrite))
	args := map[string]any{"space_id": space, "title": "Orphan", "body": "b", "idempotency_key": "k-orphan"}

	if _, err := d.Exec(`INSERT INTO idempotency_keys (user_id, idem_key, tool) VALUES ($1, 'k-orphan', 'create_page')`, alice); err != nil {
		t.Fatal(err)
	}
	res, err := sess.CallTool(ctx, &mcp.CallToolParams{Name: "create_page", Arguments: args})
	if err != nil || !res.IsError {
		t.Fatalf("fresh in-flight claim: want idempotency_in_progress, got err=%v res=%+v", err, res)
	}

	if _, err := d.Exec(`UPDATE idempotency_keys SET created_at = '2000-01-01 00:00:00' WHERE idem_key = 'k-orphan'`); err != nil {
		t.Fatal(err)
	}
	var out createPageOut
	mcpCallJSON(t, ctx, sess, "create_page", args, &out)
	if out.Page.ID == 0 {
		t.Fatalf("stale claim was not taken over: %+v", out)
	}
	var replay createPageOut
	mcpCallJSON(t, ctx, sess, "create_page", args, &replay)
	if replay.Page.ID != out.Page.ID {
		t.Fatalf("replay after takeover made a new page: %d vs %d", out.Page.ID, replay.Page.ID)
	}
}
