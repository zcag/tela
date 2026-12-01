package api

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/zcag/tela/backend/internal/auth"
)

// TestMCPUpdatePageSmallRewriteHint: resending a long page to change one line
// still writes, but the result points at patch_page edits and the mcp.tool event
// records it; a real rewrite gets neither.
func TestMCPUpdatePageSmallRewriteHint(t *testing.T) {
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
	mcpCallJSON(t, ctx, sess, "create_page", map[string]any{"space_id": space, "title": "Runbook", "body": "Old intro.\n\n" + long}, &pg)

	var out writePageOut
	mcpCallJSON(t, ctx, sess, "update_page", map[string]any{"id": pg.Page.ID, "body": "New intro.\n\n" + long}, &out)
	if !strings.Contains(out.Hint, "patch_page") {
		t.Errorf("small rewrite hint = %q, want a pointer to patch_page", out.Hint)
	}
	var detail string
	mustQueryRow(t, d, `SELECT detail FROM events WHERE type = 'mcp.tool' AND target_label = 'update_page'`, &detail)
	if !strings.Contains(detail, "small rewrite 1/") {
		t.Errorf("mcp.tool detail = %q, want the small rewrite noted", detail)
	}

	out = writePageOut{}
	mcpCallJSON(t, ctx, sess, "update_page", map[string]any{"id": pg.Page.ID, "body": strings.Repeat("rewritten\n", 150)}, &out)
	if out.Hint != "" {
		t.Errorf("full rewrite got a hint: %q", out.Hint)
	}
}

func TestSmallRewrite(t *testing.T) {
	page := strings.Repeat("line\n", 500)
	if _, _, small := smallRewrite("short\n", "shorter\n"); small {
		t.Error("a short page is never a small rewrite")
	}
	if _, _, small := smallRewrite(page, page); small {
		t.Error("no change is not a small rewrite")
	}
	if c, _, small := smallRewrite(page, "x\n"+page[5:]); !small || c != 1 {
		t.Errorf("one line changed: small=%v changed=%d", small, c)
	}
	if _, _, small := smallRewrite(page, strings.Repeat("other\n", 500)); small {
		t.Error("everything changed is a rewrite")
	}
}
