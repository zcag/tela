package jira

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/zcag/tela/backend/internal/atlas/core"
)

var update = flag.Bool("update", false, "rewrite golden files")

const searchFixture = `{"isLast":true,"issues":[
 {"key":"ATL-1","fields":{"summary":"Roadmap","created":"2020-01-01T10:00:00.000+0000","updated":"2020-01-02T10:00:00.000+0000","issuetype":{"name":"Epic"},"status":{"name":"In Progress"}}},
 {"key":"ATL-2","fields":{"summary":"Login page","description":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Build the login."}]}]},"created":"2020-01-03T10:00:00.000+0000","updated":"2020-01-05T10:00:00.000+0300","issuetype":{"name":"Story"},"status":{"name":"Done"},"priority":{"name":"High"},"assignee":{"displayName":"Ada"},"labels":["auth"],"components":[{"name":"Web"}],"parent":{"key":"ATL-1","fields":{"summary":"Roadmap","issuetype":{"name":"Epic"}}},"comment":{"comments":[{"author":{"displayName":"Bo"},"created":"2020-01-04T10:00:00.000+0000","body":"Looks good"}]}}},
 {"key":"ATL-3","fields":{"summary":"SSO","created":"2020-01-03T10:00:00.000+0000","updated":"2020-01-04T10:00:00.000+0000","issuetype":{"name":"Story"},"status":{"name":"Blocked"},"parent":{"key":"ATL-1","fields":{"summary":"Roadmap","issuetype":{"name":"Epic"}}}}}
]}`

func fakeJira(t *testing.T) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/rest/api/3/search/jql":
			var req searchJQLReq
			json.NewDecoder(r.Body).Decode(&req)
			if strings.Contains(req.JQL, "updated >=") {
				fmt.Fprint(w, `{"isLast":true,"issues":[{"key":"ATL-2","fields":{"created":"2020-01-03T10:00:00.000+0000","updated":"2020-01-05T10:00:00.000+0300"}},{"key":"ATL-3","fields":{"created":"2020-01-03T10:00:00.000+0000","updated":"2020-01-04T10:00:00.000+0000"}}]}`)
				return
			}
			if req.MaxResults == 1 {
				fmt.Fprint(w, `{"isLast":true,"issues":[{"key":"ATL-2","fields":{"updated":"2020-01-05T10:00:00.000+0300"}}]}`)
				return
			}
			fmt.Fprint(w, searchFixture)
		case "/rest/api/3/project/ATL":
			fmt.Fprint(w, `{"issueTypes":[{"name":"Epic"},{"name":"Story"}],"components":[{"name":"Web"}],"versions":[{"name":"1.0"}]}`)
		case "/rest/api/3/project/ATL/statuses":
			fmt.Fprint(w, `[{"statuses":[{"name":"To Do"},{"name":"In Progress"},{"name":"Done"}]},{"statuses":[{"name":"Blocked"},{"name":"Done"}]}]`)
		case "/rest/api/3/field":
			fmt.Fprint(w, `[{"id":"customfield_1","name":"Story Points","custom":true},{"id":"summary","name":"Summary","custom":false}]`)
		default:
			http.NotFound(w, r)
		}
	}))
}

func golden(t *testing.T, name, got string) {
	t.Helper()
	p := filepath.Join("testdata", name)
	if *update {
		if err := os.WriteFile(p, []byte(got), 0o644); err != nil {
			t.Fatal(err)
		}
		return
	}
	want, err := os.ReadFile(p)
	if err != nil {
		t.Fatalf("read golden %s: %v (run with -update)", name, err)
	}
	if string(want) != got {
		t.Errorf("%s differs from golden:\n--- got ---\n%s", name, got)
	}
}

func TestJiraConnector_Golden(t *testing.T) {
	srv := fakeJira(t)
	defer srv.Close()
	c := NewWithBase(srv.URL)
	src := core.Source{Type: core.SourceJira, Location: "https://x.atlassian.net", Subpath: "atl", SecretValue: "tok", SecretMeta: map[string]string{"email": "a@b.c"}}
	ctx := context.Background()

	snap, err := c.Acquire(ctx, src, t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	if snap.Ref != "2020-01-05T07:00:00Z" {
		t.Fatalf("ref = %q", snap.Ref)
	}
	for _, f := range []string{"schema.md", "status.md", "issues/ATL-2.md"} {
		b, err := os.ReadFile(filepath.Join(snap.Dir, f))
		if err != nil {
			t.Fatal(err)
		}
		golden(t, strings.ReplaceAll(f, "/", "_"), string(b))
	}
	files, err := c.Inventory(ctx, snap, src)
	if err != nil {
		t.Fatal(err)
	}
	var inv []string
	for _, f := range files {
		inv = append(inv, fmt.Sprintf("%s %d", f.Path, f.Lines))
	}
	golden(t, "inventory.txt", strings.Join(inv, "\n")+"\n")
	spine, err := c.Spine(ctx, snap, files)
	if err != nil {
		t.Fatal(err)
	}
	var sp []string
	for _, it := range spine {
		sp = append(sp, fmt.Sprintf("%s|%s|%s:%d|%s", it.Kind, it.Name, it.File, it.Line, it.Detail))
	}
	golden(t, "spine.txt", strings.Join(sp, "\n")+"\n")

	cs, err := c.Delta(ctx, snap, src, "2020-01-04T10:00:00Z", snap.Ref)
	if err != nil {
		t.Fatal(err)
	}
	if len(cs.Modified) != 1 || cs.Modified[0] != "issues/ATL-2.md" || len(cs.Added) != 0 {
		t.Fatalf("delta = %+v", cs)
	}
	if ch, _ := c.HasChanges(ctx, src, snap.Ref); ch {
		t.Fatal("HasChanges at the pinned ref should be false")
	}
	if ch, _ := c.HasChanges(ctx, src, "2020-01-04T00:00:00Z"); !ch {
		t.Fatal("HasChanges before the latest update should be true")
	}
}
