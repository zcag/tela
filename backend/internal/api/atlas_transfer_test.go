package api

import (
	"context"
	"database/sql"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/zcag/tela/backend/internal/auth"
)

func atlasOwnerOf(t *testing.T, d *sql.DB, projectID int64) string {
	t.Helper()
	var kind string
	var id int64
	if err := d.QueryRow(`SELECT owner_kind, owner_id FROM atlas_projects WHERE id=$1`, projectID).Scan(&kind, &id); err != nil {
		t.Fatalf("load owner: %v", err)
	}
	return fmt.Sprintf("%s:%d", kind, id)
}

func TestAtlasTransfer_PersonalToOrgAndBack(t *testing.T) {
	ts, d := newWiredServer(t)
	alice := seedUser(t, d, "alice", "alicepw12", false)
	bob := seedUser(t, d, "bob", "bobpw1234", false)
	org := seedOrg(t, d, "Acme", "acme")
	seedOrgMember(t, d, org, alice, orgRoleAdmin)
	seedOrgMember(t, d, org, bob, orgRoleMember)

	space := seedSpace(t, d, "Repo Docs", "repo-docs", alice)
	pid := seedAtlasProject(t, d, "Repo Docs", accountUser, alice, space, 0)
	cred := seedAtlasCredential(t, d, accountUser, alice, "gh", "git", "ghp_tok", nil)
	var srcID int64
	if err := d.QueryRow(`INSERT INTO atlas_sources (project_id, type, location, name, cred_id)
		VALUES ($1,'git','https://example.com/r.git','r',$2) RETURNING id`, pid, cred).Scan(&srcID); err != nil {
		t.Fatalf("seed source: %v", err)
	}
	page := seedPage(t, d, space, "Overview")
	if _, err := d.Exec(`INSERT INTO atlas_page_map (source_id, slug, page_id) VALUES ($1,'overview',$2)`, srcID, page); err != nil {
		t.Fatalf("seed page map: %v", err)
	}

	ca := loginClient(t, ts, "alice", "alicepw12")
	cb := loginClient(t, ts, "bob", "bobpw1234")
	url := fmt.Sprintf("%s/api/atlas/projects/%d/transfer", ts.URL, pid)
	toOrg := fmt.Sprintf(`{"org_id":%d,"move_output_space":true}`, org)

	if st, _ := atlasReq(t, cb, "POST", url, toOrg); st != http.StatusForbidden {
		t.Fatalf("non-owner transfer: want 403, got %d", st)
	}

	st, body := atlasReq(t, ca, "POST", url, toOrg)
	if st != http.StatusOK || !strings.Contains(body, `"kind":"org"`) {
		t.Fatalf("transfer to org: status=%d body=%s", st, body)
	}
	if got := atlasOwnerOf(t, d, pid); got != fmt.Sprintf("org:%d", org) {
		t.Fatalf("owner after transfer = %s", got)
	}
	var mapped, sameSrc int
	d.QueryRow(`SELECT COUNT(*) FROM atlas_page_map WHERE source_id=$1 AND page_id=$2`, srcID, page).Scan(&mapped)
	d.QueryRow(`SELECT COUNT(*) FROM atlas_sources WHERE id=$1 AND project_id=$2 AND cred_id=$3`, srcID, pid, cred).Scan(&sameSrc)
	if mapped != 1 || sameSrc != 1 {
		t.Fatalf("transfer must keep source + page map: mapped=%d source=%d", mapped, sameSrc)
	}
	var spaceOrg sql.NullInt64
	d.QueryRow(`SELECT org_id FROM spaces WHERE id=$1`, space).Scan(&spaceOrg)
	if !spaceOrg.Valid || spaceOrg.Int64 != org {
		t.Fatalf("output space not moved with the project: %+v", spaceOrg)
	}
	get := fmt.Sprintf("%s/api/atlas/projects/%d", ts.URL, pid)
	if st, _ := atlasReq(t, cb, "GET", get, ""); st != http.StatusOK {
		t.Fatalf("org member should now see the project, got %d", st)
	}

	// Back to personal: alice's own credential is still usable by her.
	st, body = atlasReq(t, ca, "POST", url, `{"org_id":null}`)
	if st != http.StatusOK {
		t.Fatalf("transfer back to personal: status=%d body=%s", st, body)
	}
	if got := atlasOwnerOf(t, d, pid); got != fmt.Sprintf("user:%d", alice) {
		t.Fatalf("owner after transfer back = %s", got)
	}
}

func TestAtlasTransfer_Refusals(t *testing.T) {
	ts, d := newWiredServer(t)
	alice := seedUser(t, d, "alice", "alicepw12", false)
	org := seedOrg(t, d, "Acme", "acme")
	other := seedOrg(t, d, "Other", "other")
	seedOrgMember(t, d, org, alice, orgRoleAdmin)
	seedOrgMember(t, d, other, alice, orgRoleMember)
	ca := loginClient(t, ts, "alice", "alicepw12")

	personal := seedAtlasProject(t, d, "Mine", accountUser, alice, 0, 0)
	url := func(pid int64) string { return fmt.Sprintf("%s/api/atlas/projects/%d/transfer", ts.URL, pid) }

	// Only an admin of the target org may receive a project.
	if st, _ := atlasReq(t, ca, "POST", url(personal), fmt.Sprintf(`{"org_id":%d}`, other)); st != http.StatusForbidden {
		t.Fatalf("transfer to org where caller is a member: want 403, got %d", st)
	}

	// An org credential must not follow the project into someone's personal account.
	orgProj := seedAtlasProject(t, d, "Org", accountOrg, org, 0, 0)
	orgCred := seedAtlasCredential(t, d, accountOrg, org, "org-gh", "git", "tok", nil)
	if _, err := d.Exec(`INSERT INTO atlas_sources (project_id, type, location, name, cred_id)
		VALUES ($1,'git','https://example.com/o.git','o',$2)`, orgProj, orgCred); err != nil {
		t.Fatalf("seed org source: %v", err)
	}
	st, body := atlasReq(t, ca, "POST", url(orgProj), `{"org_id":null}`)
	if st != http.StatusConflict || !strings.Contains(body, "credential_not_transferable") {
		t.Fatalf("org cred to personal: status=%d body=%s", st, body)
	}
	if got := atlasOwnerOf(t, d, orgProj); got != fmt.Sprintf("org:%d", org) {
		t.Fatalf("refused transfer changed the owner: %s", got)
	}

	// Not while a run is in flight.
	src := seedAtlasSource(t, d, personal, "https://example.com/p.git", "")
	seedAtlasRun(t, d, src, "running")
	st, body = atlasReq(t, ca, "POST", url(personal), fmt.Sprintf(`{"org_id":%d}`, org))
	if st != http.StatusConflict || !strings.Contains(body, "run_active") {
		t.Fatalf("transfer during run: status=%d body=%s", st, body)
	}
}

// A project whose output space was deleted after its pages were moved elsewhere
// publishes new pages next to the mapped ones, not into a fresh space.
func TestAtlasOutputSpace_AdoptsMappedSpace(t *testing.T) {
	d := newAPITestDB(t)
	srv := New(d)
	ctx := context.Background()
	alice := seedUser(t, d, "alice", "alicepw12", false)
	moved := seedSpace(t, d, "Team Docs", "team-docs", alice)
	pid := seedAtlasProject(t, d, "Repo Docs", accountUser, alice, 0, 0)
	src := seedAtlasSource(t, d, pid, "https://example.com/r.git", "abc")
	page := seedPage(t, d, moved, "Overview")
	if _, err := d.Exec(`INSERT INTO atlas_page_map (source_id, slug, page_id) VALUES ($1,'overview',$2)`, src, page); err != nil {
		t.Fatalf("seed page map: %v", err)
	}
	var spaces int
	d.QueryRow(`SELECT COUNT(*) FROM spaces`).Scan(&spaces)

	proj, _ := loadAtlasProject(ctx, d, pid)
	got, _, ae := srv.ensureOutputSpace(ctx, proj)
	if ae != nil || got != moved {
		t.Fatalf("ensureOutputSpace = %d (ae=%+v), want the mapped space %d", got, ae, moved)
	}
	var after int
	d.QueryRow(`SELECT COUNT(*) FROM spaces`).Scan(&after)
	if after != spaces {
		t.Fatalf("a new space was created: %d -> %d", spaces, after)
	}
	reloaded, _ := loadAtlasProject(ctx, d, pid)
	if reloaded.OutputSpaceID == nil || *reloaded.OutputSpaceID != moved {
		t.Fatalf("adopted space not persisted: %+v", reloaded.OutputSpaceID)
	}
}

// Monthly usage stays with the account that owned the project when the run was
// queued: a transfer moves future runs, not this month's past ones.
func TestAtlasTransfer_UsageStaysWithPayer(t *testing.T) {
	t.Setenv("TELA_LLM_URL", "http://127.0.0.1:1/v1")
	t.Setenv("TELA_RAG_EMBED_URL", "http://127.0.0.1:1")
	d := newAPITestDB(t)
	srv := New(d)
	ctx := context.Background()
	alice := seedUser(t, d, "alice", "alicepw12", false)
	org := seedOrg(t, d, "Acme", "acme")
	seedOrgMember(t, d, org, alice, orgRoleAdmin)
	pid := seedAtlasProject(t, d, "Repo Docs", accountUser, alice, 0, 0)
	src := seedAtlasSource(t, d, pid, "/nonexistent/atlas-repo", "")

	runID, ae := srv.atlas.StartRun(ctx, src)
	if ae != nil {
		t.Fatalf("start run: %+v", ae)
	}
	var kind string
	var id int64
	if err := d.QueryRow(`SELECT account_kind, account_id FROM atlas_runs WHERE id=$1`, runID).Scan(&kind, &id); err != nil || kind != accountUser || id != alice {
		t.Fatalf("run not stamped with the owner: %s:%d err=%v", kind, id, err)
	}
	// The dispatcher picks the run up (and fails it: the repo doesn't exist);
	// wait for it to settle, then count it as a finished run.
	for i := 0; i < 600; i++ {
		var st string
		d.QueryRow(`SELECT status FROM atlas_runs WHERE id=$1`, runID).Scan(&st)
		if st != "pending" && st != "running" {
			break
		}
		time.Sleep(100 * time.Millisecond)
	}
	if _, err := d.Exec(`UPDATE atlas_runs SET status='done' WHERE id=$1`, runID); err != nil {
		t.Fatal(err)
	}

	u := &auth.User{ID: alice}
	if ae := srv.transferAtlasProjectCore(ctx, u, nil, pid, transferAtlasProjectRequest{OrgID: &org}); ae != nil {
		t.Fatalf("transfer: %+v", ae)
	}
	personal, _ := countAtlasRunsThisMonth(ctx, d, account{Kind: accountUser, ID: alice})
	orgRuns, _ := countAtlasRunsThisMonth(ctx, d, account{Kind: accountOrg, ID: org})
	if personal != 1 || orgRuns != 0 {
		t.Fatalf("runs this month: personal=%d org=%d, want 1/0", personal, orgRuns)
	}
}
