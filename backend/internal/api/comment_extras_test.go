package api

import (
	"context"
	"testing"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/zcag/tela/backend/internal/auth"
)

// TestCommentSuggestionsReactionsPageLevel covers the agent-proposes,
// person-applies loop: an agent suggests a change, applying it rewrites just
// that passage and resolves the thread, a stale passage is refused rather than
// guessed at; plus reactions toggling and page-level threads.
func TestCommentSuggestionsReactionsPageLevel(t *testing.T) {
	ts, d := newWiredServer(t)
	alice := seedUser(t, d, "alice", "alicepw12", false)
	space := seedSpace(t, d, "Docs", "docs", alice)
	page := mustPage(t, d, space, "Runbook", "Deploys run on Fridays after lunch.\n\nRollback: redeploy the previous tag.\n")

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	sess := mcpSession(t, ctx, ts, seedReadKey(t, d, alice, auth.ScopeWrite))

	var sug commentOut
	mcpCallJSON(t, ctx, sess, "add_comment", map[string]any{
		"page_id": page, "anchor": map[string]any{"exact": "on Fridays after lunch"},
		"body": "", "suggestion": "Monday to Thursday, 10:00 to 16:00 UTC",
	}, &sug)
	if sug.Comment.Suggestion == nil {
		t.Fatalf("suggestion not stored: %+v", sug.Comment)
	}
	var applied commentOut
	mcpCallJSON(t, ctx, sess, "update_comment", map[string]any{"comment_id": sug.Comment.ID, "apply_suggestion": true}, &applied)
	if applied.Comment.SuggestionAppliedAt == nil || !applied.Comment.Resolved {
		t.Fatalf("apply did not mark the thread: %+v", applied.Comment)
	}
	var body string
	mustQueryRow(t, d, `SELECT body FROM pages WHERE id = $1`, &body, page)
	if body != "Deploys run Monday to Thursday, 10:00 to 16:00 UTC.\n\nRollback: redeploy the previous tag.\n" {
		t.Fatalf("body after apply = %q", body)
	}

	// A suggestion whose passage has since changed is refused, not guessed.
	var stale commentOut
	mcpCallJSON(t, ctx, sess, "add_comment", map[string]any{
		"page_id": page, "anchor": map[string]any{"exact": "previous tag"}, "body": "x", "suggestion": "last tag before any migration",
	}, &stale)
	if _, err := d.Exec(`UPDATE pages SET body = 'Rollback: redeploy the old tag.' WHERE id = $1`, page); err != nil {
		t.Fatal(err)
	}
	res, err := sess.CallTool(ctx, &mcp.CallToolParams{Name: "update_comment", Arguments: map[string]any{"comment_id": stale.Comment.ID, "apply_suggestion": true}})
	if err != nil || !res.IsError {
		t.Fatalf("stale suggestion should be refused: %v %v", err, res)
	}

	// Page-level threads need the explicit flag; a forgotten anchor still errors.
	var pl commentOut
	mcpCallJSON(t, ctx, sess, "add_comment", map[string]any{"page_id": page, "page_level": true, "body": "is this page still owned by ops?"}, &pl)
	if pl.Comment.AnchorExact != nil {
		t.Fatalf("page-level comment carries an anchor: %+v", pl.Comment)
	}
	res, _ = sess.CallTool(ctx, &mcp.CallToolParams{Name: "add_comment", Arguments: map[string]any{"page_id": page, "body": "no anchor"}})
	if !res.IsError {
		t.Fatal("a root without anchor or page_level should be refused")
	}

	// Reactions toggle per user and come back on the listing.
	client := loginClient(t, ts, "alice", "alicepw12")
	react := func(url, body string, want int) {
		t.Helper()
		resp, err := postJSON(client, url, body)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if resp.StatusCode != want {
			t.Fatalf("POST %s %s = %d, want %d", url, body, resp.StatusCode, want)
		}
	}
	for range 2 {
		react(ts.URL+"/api/comments/"+itoa(pl.Comment.ID)+"/reactions", `{"emoji":"👍"}`, 200)
	}
	react(ts.URL+"/api/comments/"+itoa(pl.Comment.ID)+"/reactions", `{"emoji":"✅"}`, 200)
	react(ts.URL+"/api/comments/"+itoa(pl.Comment.ID)+"/reactions", `{"emoji":"🍕"}`, 400)
	var list listCommentsOut
	mcpCallJSON(t, ctx, sess, "list_comments", map[string]any{"page_id": page, "status": "all"}, &list)
	for _, th := range list.Threads {
		if th.Root.ID != pl.Comment.ID {
			continue
		}
		if len(th.Root.Reactions) != 1 || th.Root.Reactions[0].Emoji != "✅" || th.Root.Reactions[0].Users[0] != "alice" {
			t.Fatalf("reactions = %+v, want only ✅ by alice", th.Root.Reactions)
		}
		return
	}
	t.Fatal("page-level thread missing from list")
}
