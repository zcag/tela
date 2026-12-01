package api

import (
	"context"
	"testing"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/zcag/tela/backend/internal/auth"
)

// TestCommentReviewFixes pins the behaviours a review found missing: Apply must
// not rewrite a lookalike of the commented passage, a viewer is never notified
// of a comment they can't read, a reply reopens a resolved thread, and a
// mention added by editing a comment notifies.
func TestCommentReviewFixes(t *testing.T) {
	ts, d := newWiredServer(t)
	alice := seedUser(t, d, "alice", "alicepw12", false)
	bob := seedUser(t, d, "bob", "bobpw1234", false)
	vera := seedUser(t, d, "vera", "verapw123", false)
	space := seedSpace(t, d, "Docs", "docs", alice)
	seedMember(t, d, space, bob, "editor")
	seedMember(t, d, space, vera, "viewer")
	page := mustPage(t, d, space, "Keys", "Rotate the **API** key monthly.\n\nThe API key lives in the vault.\n")

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	sess := mcpSession(t, ctx, ts, seedReadKey(t, d, alice, auth.ScopeWrite))

	// "API key" is once in the markdown but twice on screen: refuse.
	var sug commentOut
	mcpCallJSON(t, ctx, sess, "add_comment", map[string]any{
		"page_id": page, "anchor": map[string]any{"exact": "API key"}, "body": "x", "suggestion": "API token",
	}, &sug)
	res, err := sess.CallTool(ctx, &mcp.CallToolParams{Name: "update_comment", Arguments: map[string]any{"comment_id": sug.Comment.ID, "apply_suggestion": true}})
	if err != nil || !res.IsError {
		t.Fatalf("apply on a passage that repeats on screen should be refused: %v %v", err, res)
	}
	var body string
	mustQueryRow(t, d, `SELECT body FROM pages WHERE id = $1`, &body, page)
	if body != "Rotate the **API** key monthly.\n\nThe API key lives in the vault.\n" {
		t.Fatalf("page changed: %q", body)
	}

	// A viewer mentioned in a comment hears nothing; an editor does.
	var root commentOut
	mcpCallJSON(t, ctx, sess, "add_comment", map[string]any{
		"page_id": page, "anchor": map[string]any{"exact": "monthly"}, "body": "@vera @bob is monthly enough?",
	}, &root)
	var n int
	mustQueryRow(t, d, `SELECT COUNT(*) FROM notifications WHERE type = 'mention' AND user_id = $1`, &n, vera)
	if n != 0 {
		t.Errorf("viewer got %d mention notifications", n)
	}
	mustQueryRow(t, d, `SELECT COUNT(*) FROM notifications WHERE type = 'mention' AND user_id = $1`, &n, bob)
	if n != 1 {
		t.Errorf("editor got %d mention notifications, want 1", n)
	}

	// A mention added by an edit notifies; editing again doesn't repeat it.
	var plain commentOut
	mcpCallJSON(t, ctx, sess, "add_comment", map[string]any{
		"page_id": page, "anchor": map[string]any{"exact": "vault"}, "body": "which vault?",
	}, &plain)
	for _, b := range []string{"which vault? @bob", "which vault, @bob?"} {
		var up commentOut
		mcpCallJSON(t, ctx, sess, "update_comment", map[string]any{"comment_id": plain.Comment.ID, "body": b}, &up)
	}
	mustQueryRow(t, d, `SELECT COUNT(*) FROM notifications WHERE type = 'mention' AND user_id = $1`, &n, bob)
	if n != 2 {
		t.Errorf("bob mention notifications after edits = %d, want 2", n)
	}

	// Replying to a resolved thread reopens it.
	var x commentOut
	mcpCallJSON(t, ctx, sess, "update_comment", map[string]any{"comment_id": root.Comment.ID, "resolved": true}, &x)
	mcpCallJSON(t, ctx, sess, "add_comment", map[string]any{"page_id": page, "parent_id": root.Comment.ID, "body": "actually, weekly"}, &x)
	var resolved int
	mustQueryRow(t, d, `SELECT resolved FROM comments WHERE id = $1`, &resolved, root.Comment.ID)
	if resolved != 0 {
		t.Error("a reply should reopen a resolved thread")
	}
}
