package api

import (
	"context"
	"io"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/zcag/tela/backend/internal/auth"
)

// While a page is open in an editor, Apply is refused (it would reload that
// editor and can drop its last keystrokes); a person can force it, an agent
// cannot. With nobody editing it goes straight through.
func TestApplySuggestionWhileEditing(t *testing.T) {
	ts, d := newWSWiredServer(t)
	owner := seedUser(t, d, "owner", "ownerpw1", false)
	spaceID := seedSpace(t, d, "S", "s", owner)
	pageID := mustPage(t, d, spaceID, "P", "Deploys run on Fridays.\n")

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	sess := mcpSession(t, ctx, ts, seedReadKey(t, d, owner, auth.ScopeWrite))
	var sug commentOut
	mcpCallJSON(t, ctx, sess, "add_comment", map[string]any{
		"page_id": pageID, "anchor": map[string]any{"exact": "on Fridays"}, "body": "x", "suggestion": "Monday to Thursday",
	}, &sug)

	cli := loginClient(t, ts, "owner", "ownerpw1")
	conn, _, err := websocket.Dial(ctx, wsURLFor(ts, pageID), &websocket.DialOptions{HTTPClient: cli})
	if err != nil {
		t.Fatalf("dial: %v", err)
	}
	defer conn.CloseNow()
	conn.SetReadLimit(wsReadLimit)
	if _, _, err := conn.Read(ctx); err != nil {
		t.Fatalf("read sync-init: %v", err)
	}

	res, err := sess.CallTool(ctx, &mcp.CallToolParams{Name: "update_comment", Arguments: map[string]any{"comment_id": sug.Comment.ID, "apply_suggestion": true}})
	if err != nil || !res.IsError || !strings.Contains(mcpErrText(res), "page_being_edited") {
		t.Fatalf("agent apply during an edit session: want page_being_edited, got %v %v", err, res)
	}

	url := ts.URL + "/api/comments/" + itoa(sug.Comment.ID) + "/apply"
	resp, err := postJSON(cli, url, `{}`)
	if err != nil {
		t.Fatal(err)
	}
	raw, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode != 409 || !strings.Contains(string(raw), "page_being_edited") {
		t.Fatalf("apply during an edit session = %d %s, want 409 page_being_edited", resp.StatusCode, raw)
	}

	resp, err = postJSON(cli, url, `{"force":true}`)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != 200 {
		t.Fatalf("forced apply = %d, want 200", resp.StatusCode)
	}
	var body string
	mustQueryRow(t, d, `SELECT body FROM pages WHERE id = $1`, &body, pageID)
	if body != "Deploys run Monday to Thursday.\n" {
		t.Fatalf("body after forced apply = %q", body)
	}
}
