package api

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/zcag/tela/backend/internal/auth"
)

func TestApplyTextEdits(t *testing.T) {
	body := "# A\n\nalpha beta\n\n## B\n\nbeta gamma\n"
	got, spans, err := applyTextEdits(body, []textEdit{
		{OldText: "alpha beta", NewText: "alpha BETA"},
		{OldText: "gamma", NewText: "delta epsilon"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if want := "# A\n\nalpha BETA\n\n## B\n\nbeta delta epsilon\n"; got != want {
		t.Fatalf("body = %q, want %q", got, want)
	}
	for i, want := range []string{"alpha BETA", "delta epsilon"} {
		if s := got[spans[i][0]:spans[i][1]]; s != want {
			t.Errorf("span %d = %q, want %q", i, s, want)
		}
	}

	if _, _, err := applyTextEdits(body, []textEdit{{OldText: "beta", NewText: "x"}}); err == nil || !strings.Contains(err.Error(), "matches 2 places") {
		t.Errorf("ambiguous edit: err = %v", err)
	}
	all, spans, err := applyTextEdits(body, []textEdit{{OldText: "alpha", NewText: "a"}, {OldText: "beta", NewText: "b", ReplaceAll: true}})
	if err != nil || all != "# A\n\na b\n\n## B\n\nb gamma\n" {
		t.Fatalf("replace_all: %q %v", all, err)
	}
	if s := all[spans[0][0]:spans[0][1]]; s != "a" {
		t.Errorf("earlier span after replace_all = %q", s)
	}
	if _, _, err := applyTextEdits(body, []textEdit{{OldText: "alpha  beta", NewText: "x"}}); err == nil || !strings.Contains(err.Error(), "whitespace") {
		t.Errorf("whitespace near-miss should be named: %v", err)
	}
	if _, _, err := applyTextEdits(body, []textEdit{{OldText: "a", NewText: "a"}}); err == nil {
		t.Error("no-op edit should be refused")
	}
}

func TestExcerptAround(t *testing.T) {
	body := "l1\nl2\nl3 HIT\nl4\nl5\n"
	from := strings.Index(body, "HIT")
	if got := excerptAround(body, from, from+3, 1); got != "l2\nl3 HIT\nl4" {
		t.Fatalf("excerpt = %q", got)
	}
	if got := excerptAround(body, 0, 2, 1); got != "l1\nl2" {
		t.Fatalf("excerpt at start = %q", got)
	}
}

// TestMCPPatchPageEdits drives the find-and-replace mode end to end: the write
// lands, the result carries an excerpt and no body, and get_page section reads
// one section only.
func TestMCPPatchPageEdits(t *testing.T) {
	ts, d := newWiredServer(t)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	seedUser(t, d, "alice", "alicepw12", false)
	var alice int64
	mustQueryRow(t, d, `SELECT id FROM users WHERE username = 'alice'`, &alice)
	space := seedSpace(t, d, "Docs", "docs", alice)
	sess := mcpSession(t, ctx, ts, seedReadKey(t, d, alice, auth.ScopeWrite))

	long := strings.Repeat("filler line\n", 200)
	var pg createPageOut
	mcpCallJSON(t, ctx, sess, "create_page", map[string]any{"space_id": space, "title": "Runbook",
		"body": "# Setup\n\nInstall with apt.\n\n## Deploy\n\nRun make deploy on Fridays.\n\n# Notes\n\n" + long}, &pg)

	raw, res := mcpCallRawJSON(t, ctx, sess, "patch_page", map[string]any{"id": pg.Page.ID,
		"edits": []map[string]any{{"old_text": "on Fridays", "new_text": "on any weekday"}}})
	if res.IsError {
		t.Fatalf("patch_page edits: %s", mcpErrText(res))
	}
	if strings.Contains(string(raw), "filler line") {
		t.Errorf("patch_page echoed the body: %d bytes", len(raw))
	}
	if !strings.Contains(string(raw), "Run make deploy on any weekday.") {
		t.Errorf("patch_page result has no excerpt of the change: %s", raw)
	}

	var sec getPageOut
	mcpCallJSON(t, ctx, sess, "get_page", map[string]any{"id": pg.Page.ID, "section": "Setup > Deploy"}, &sec)
	if sec.Page.Body != "## Deploy\n\nRun make deploy on any weekday." {
		t.Errorf("get_page section body = %q", sec.Page.Body)
	}

	for _, args := range []map[string]any{
		{"id": pg.Page.ID, "edits": []map[string]any{{"old_text": "not on the page", "new_text": "x"}}},
		{"id": pg.Page.ID, "edits": []map[string]any{{"old_text": "Install", "new_text": "x"}}, "target": "Setup", "operation": "append"},
		{"id": pg.Page.ID},
	} {
		r, err := sess.CallTool(ctx, &mcp.CallToolParams{Name: "patch_page", Arguments: args})
		if err != nil {
			t.Fatal(err)
		}
		if !r.IsError {
			t.Errorf("patch_page %v: want an error", args)
		}
	}
}
