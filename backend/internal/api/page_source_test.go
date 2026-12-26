package api

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/zcag/tela/backend/internal/models"
)

type sourceReply struct {
	Page   models.Page `json:"page"`
	Source string      `json:"source"`
	Code   string      `json:"code"`
	Error  string      `json:"error"`
}

// The Markdown view: what GET /source shows is the whole page, and PATCH
// `source` stores exactly that, properties included (GitHub issue #29).
func TestPageSource(t *testing.T) {
	ts, d := newWiredServer(t)
	alice := seedUser(t, d, "alice", "alicepw12", false)
	bob := seedUser(t, d, "bob", "bobpw1234", false)
	space := seedSpace(t, d, "Docs", "docs", alice)
	seedMember(t, d, space, bob, "viewer")
	client := loginClient(t, ts, "alice", "alicepw12")

	do := func(c *http.Client, method, path, body string) (int, sourceReply, string) {
		t.Helper()
		req, _ := http.NewRequest(method, ts.URL+path, strings.NewReader(body))
		resp, err := c.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		raw, _ := io.ReadAll(resp.Body)
		var out sourceReply
		_ = json.Unmarshal(raw, &out)
		return resp.StatusCode, out, string(raw)
	}
	id := seedPageInSpace(t, d, space, nil, "Runbook", "Body\n")
	path := fmt.Sprintf("/api/pages/%d", id)
	stored := func() (body, props string, version int64) {
		t.Helper()
		if err := d.QueryRow(`SELECT body, props::text, version FROM pages WHERE id = $1`, id).Scan(&body, &props, &version); err != nil {
			t.Fatal(err)
		}
		return
	}
	save := func(source string, extra map[string]any) (int, sourceReply) {
		t.Helper()
		m := map[string]any{"source": source}
		for k, v := range extra {
			m[k] = v
		}
		b, _ := json.Marshal(m)
		st, out, _ := do(client, http.MethodPatch, path, string(b))
		return st, out
	}
	expect := func(step string, st int, wantBody, wantProps string) {
		t.Helper()
		body, props, _ := stored()
		if st != http.StatusOK || body != wantBody || props != wantProps {
			t.Fatalf("%s: %d body=%q props=%s, want body=%q props=%s", step, st, body, props, wantBody, wantProps)
		}
	}

	if _, out, _ := do(client, http.MethodGet, path+"/source", ""); out.Source != "Body\n" || out.Page.ID != id {
		t.Fatalf("plain page source = %+v", out)
	}
	st, _ := save("---\ntype: Wiki\ntags: [oss, wiki]\nsources:\n  - id: a\n    url: x\n---\n\nBody\n", nil)
	expect("add", st, "Body\n", `{"tags": ["oss", "wiki"], "type": "Wiki", "sources": [{"id": "a", "url": "x"}]}`)

	// The reported loss: change one property, keep the rest.
	_, out, _ := do(client, http.MethodGet, path+"/source", "")
	st, _ = save(strings.Replace(out.Source, "type: Wiki", "type: Wiki2", 1), nil)
	expect("edit one", st, "Body\n", `{"tags": ["oss", "wiki"], "type": "Wiki2", "sources": [{"id": "a", "url": "x"}]}`)

	// A broken block saves nothing and says why.
	_, _, before := stored()
	st, out = save("---\ntype: Wiki3\ntags: [oss\n---\n\nNew body\n", nil)
	if st != http.StatusBadRequest || out.Code != "invalid_frontmatter" || !strings.Contains(out.Error, "YAML") {
		t.Fatalf("broken block: %d %+v", st, out)
	}
	if body, _, v := stored(); body != "Body\n" || v != before {
		t.Fatalf("broken block changed the page: body=%q version %d->%d", body, before, v)
	}

	if st, out = save("x", map[string]any{"base_version": before - 1}); st != http.StatusConflict {
		t.Fatalf("stale base: %d %+v", st, out)
	}
	if st, out = save("x", map[string]any{"body": "y"}); st != http.StatusBadRequest || out.Code != "invalid_source" {
		t.Fatalf("source with body: %d %+v", st, out)
	}

	st, _ = save("---\nid: 9\ntitle: Other\na: 1\n---\nBody\n", nil)
	expect("reserved dropped", st, "Body\n", `{"a": 1}`)
	st, _ = save("Body\n", nil)
	expect("block removed", st, "Body\n", `{}`)
	// A second block is content, not eaten.
	st, _ = save("---\na: 1\n---\n\n---\nb: 2\n---\nBody\n", nil)
	expect("second block", st, "---\nb: 2\n---\nBody\n", `{"a": 1}`)

	// Untouched props are not rewritten through float64.
	mustExec(t, d, `UPDATE pages SET props = '{"n": 9007199254740993}' WHERE id = $1`, id)
	_, out, _ = do(client, http.MethodGet, path+"/source", "")
	st, _ = save(out.Source+"more\n", nil)
	expect("big number", st, "---\nb: 2\n---\nBody\nmore\n", `{"n": 9007199254740993}`)

	// A plain body save still leaves the props alone.
	st, _, _ = do(client, http.MethodPatch, path, `{"body":"rich\n"}`)
	expect("rich save", st, "rich\n", `{"n": 9007199254740993}`)

	viewer := loginClient(t, ts, "bob", "bobpw1234")
	if st, _, _ := do(viewer, http.MethodGet, path+"/source", ""); st != http.StatusOK {
		t.Fatalf("viewer read: %d", st)
	}
	if st, _, _ := do(viewer, http.MethodPatch, path, `{"source":"x"}`); st != http.StatusForbidden {
		t.Fatalf("viewer write: %d", st)
	}

	mustExec(t, d, `UPDATE pages SET props = '{"deck": true}' WHERE id = $1`, id)
	if st, out, _ := do(client, http.MethodGet, path+"/source", ""); st != http.StatusBadRequest || out.Code != "invalid_source" {
		t.Fatalf("deck source: %d %+v", st, out)
	}
	if st, out := save("x", nil); st != http.StatusBadRequest || out.Code != "invalid_source" {
		t.Fatalf("deck save: %d %+v", st, out)
	}
}

func TestLintSource(t *testing.T) {
	s, p := seedLintPage(t, "Home")
	lint := func(text string) pageLintOut { return s.lintSource(t.Context(), p, text) }

	if out := lint("---\ntype: Wiki\nsources:\n  - id: a\n---\n\nHi\n"); !out.OK || len(out.Issues) != 0 {
		t.Errorf("clean: %+v", out)
	}
	// Line numbers are the text's, not the body's.
	if out := lint("---\na: 1\n---\n\n:::nosuch\nx\n:::\n"); len(out.Issues) != 1 || out.Issues[0].Line != 5 {
		t.Errorf("offset: %+v", out.Issues)
	}
	out := lint("---\ndate: 2026-01-01\ntitle: T\nurl: x\n---\nHi\n")
	if got := lintRules(out); len(got) != 1 || got[0] != "reserved-property" {
		t.Fatalf("rules = %v", got)
	}
	for _, want := range []string{"`date`, `url`", "`title`"} {
		if !strings.Contains(out.Issues[0].Message, want) {
			t.Errorf("message %q lacks %s", out.Issues[0].Message, want)
		}
	}
	if h := forHumans(out); h.OK || h.Warnings != 1 {
		t.Errorf("forHumans = %+v", h)
	}
	if out := lint("---\na: [\n---\nHi\n"); len(out.Issues) != 0 {
		t.Errorf("broken block: %+v", out.Issues)
	}
}
