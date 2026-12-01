package api

import (
	"context"
	"reflect"
	"testing"
	"time"

	"github.com/zcag/tela/backend/internal/auth"
)

func TestParseCommentMentions(t *testing.T) {
	got := parseCommentMentions("@bob can you check? cc @Carol.d, not mail@example.com or @bob again.")
	if want := []string{"bob", "carol.d"}; !reflect.DeepEqual(got, want) {
		t.Fatalf("mentions = %v, want %v", got, want)
	}
}

// TestCommentViaAndMentions: an agent's comment is marked via=agent and its
// @mention notifies the member it names (and nobody outside the space).
func TestCommentViaAndMentions(t *testing.T) {
	ts, d := newWiredServer(t)
	alice := seedUser(t, d, "alice", "alicepw12", false)
	bob := seedUser(t, d, "bob", "bobpw1234", false)
	seedUser(t, d, "mallory", "mallorypw1", false)
	space := seedSpace(t, d, "Docs", "docs", alice)
	seedMember(t, d, space, bob, "editor")
	page := mustPage(t, d, space, "Runbook", "step one\nstep two")

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	sess := mcpSession(t, ctx, ts, seedReadKey(t, d, alice, auth.ScopeWrite))
	var c commentOut
	mcpCallJSON(t, ctx, sess, "add_comment", map[string]any{
		"page_id": page, "anchor": map[string]any{"exact": "step two"},
		"body": "@bob is this still true? (@mallory too)",
	}, &c)
	if c.Comment.Via != "agent" {
		t.Errorf("via = %q, want agent", c.Comment.Via)
	}
	var n int
	mustQueryRow(t, d, `SELECT COUNT(*) FROM notifications WHERE type = 'mention' AND user_id = $1`, &n, bob)
	if n != 1 {
		t.Errorf("bob mention notifications = %d, want 1", n)
	}
	mustQueryRow(t, d, `SELECT COUNT(*) FROM notifications WHERE type = 'mention' AND user_id <> $1`, &n, bob)
	if n != 0 {
		t.Errorf("non-member or author notified: %d rows", n)
	}
}
