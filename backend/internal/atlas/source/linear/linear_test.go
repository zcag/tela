package linear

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
	"github.com/zcag/tela/backend/internal/atlas/source"
)

var update = flag.Bool("update", false, "rewrite golden files")

const page1 = `{"data":{"issues":{"nodes":[
 {"identifier":"ENG-2","title":"Login page","description":"Build the **login**.","createdAt":"2020-01-03T10:00:00.000Z","updatedAt":"2020-01-05T10:00:00.000Z","priorityLabel":"High","estimate":3,
  "state":{"name":"Done","type":"completed"},"assignee":{"name":"Ada"},"creator":{"name":"Bo"},"project":{"name":"Auth revamp"},
  "cycle":{"number":12,"name":""},"labels":{"nodes":[{"name":"frontend"}]},
  "comments":{"nodes":[{"body":"Looks good","createdAt":"2020-01-04T10:00:00.000Z","user":{"name":"Bo"}}]}}
 ],"pageInfo":{"hasNextPage":true,"endCursor":"c1"}}}}`

const page2 = `{"data":{"issues":{"nodes":[
 {"identifier":"ENG-3","title":"SSO","createdAt":"2020-01-03T10:00:00.000Z","updatedAt":"2020-01-04T10:00:00.000Z",
  "state":{"name":"In Review","type":"started"},"project":{"name":"Auth revamp"},"labels":{"nodes":[]},"comments":{"nodes":[]}},
 {"identifier":"ENG-4","title":"Rate limits","createdAt":"2020-01-02T10:00:00.000Z","updatedAt":"2020-01-02T11:00:00.000Z",
  "state":{"name":"Blocked","type":"unstarted"},"labels":{"nodes":[]},"comments":{"nodes":[]}}
 ],"pageInfo":{"hasNextPage":false,"endCursor":"c2"}}}}`

const teamResp = `{"data":{"teams":{"nodes":[{"key":"ENG","name":"Engineering",
 "states":{"nodes":[{"name":"Done","type":"completed","position":3},{"name":"Todo","type":"unstarted","position":0},{"name":"In Review","type":"started","position":2},{"name":"Blocked","type":"unstarted","position":1}]},
 "labels":{"nodes":[{"name":"frontend"},{"name":"backend"}]}}]}}}`

type gqlReq struct {
	Query     string         `json:"query"`
	Variables map[string]any `json:"variables"`
}

func fakeLinear(t *testing.T, seen *[]gqlReq) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if got := r.Header.Get("Authorization"); got != "lin_api_test" {
			fmt.Fprint(w, `{"errors":[{"message":"Authentication required"}]}`)
			return
		}
		var req gqlReq
		json.NewDecoder(r.Body).Decode(&req)
		*seen = append(*seen, req)
		filter, _ := json.Marshal(req.Variables["filter"])
		since := strings.Contains(string(filter), "updatedAt")
		switch {
		case strings.HasPrefix(req.Query, "query Team"):
			fmt.Fprint(w, teamResp)
		case strings.HasPrefix(req.Query, "query Probe"):
			if strings.Contains(string(filter), "2020-01-05T10:00:00Z") {
				fmt.Fprint(w, `{"data":{"issues":{"nodes":[]}}}`)
				return
			}
			fmt.Fprint(w, `{"data":{"issues":{"nodes":[{"updatedAt":"2020-01-05T10:00:00.000Z"}]}}}`)
		case since:
			fmt.Fprint(w, `{"data":{"issues":{"nodes":[
			 {"identifier":"ENG-2","createdAt":"2020-01-03T10:00:00.000Z","updatedAt":"2020-01-05T10:00:00.000Z","state":{},"labels":{"nodes":[]},"comments":{"nodes":[]}},
			 {"identifier":"ENG-5","createdAt":"2020-01-05T09:00:00.000Z","updatedAt":"2020-01-05T09:00:00.000Z","state":{},"labels":{"nodes":[]},"comments":{"nodes":[]}}
			],"pageInfo":{"hasNextPage":false}}}}`)
		case req.Variables["after"] == "c1":
			fmt.Fprint(w, page2)
		default:
			fmt.Fprint(w, page1)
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

func TestLinearConnector(t *testing.T) {
	var seen []gqlReq
	srv := fakeLinear(t, &seen)
	defer srv.Close()
	c := NewWithEndpoint(srv.URL)
	src := core.Source{Type: core.SourceLinear, Location: "https://linear.app/acme", Subpath: "eng", Include: "Auth revamp", SecretValue: "lin_api_test"}
	ctx := context.Background()

	snap, err := c.Acquire(ctx, src, t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	if snap.Ref != "2020-01-05T10:00:00Z" {
		t.Fatalf("ref = %q", snap.Ref)
	}
	filter, _ := json.Marshal(seen[0].Variables["filter"])
	if want := `{"project":{"name":{"in":["Auth revamp"]}},"team":{"key":{"eq":"ENG"}}}`; string(filter) != want {
		t.Fatalf("scope filter = %s, want %s", filter, want)
	}
	for _, f := range []string{"schema.md", "status.md", "issues/ENG-2.md"} {
		b, err := os.ReadFile(filepath.Join(snap.Dir, f))
		if err != nil {
			t.Fatal(err)
		}
		golden(t, strings.ReplaceAll(f, "/", "_"), string(b))
	}

	files, err := c.Inventory(ctx, snap, src)
	if err != nil || len(files) != 5 {
		t.Fatalf("inventory: %d files, err=%v", len(files), err)
	}
	spine, err := c.Spine(ctx, snap, files)
	if err != nil {
		t.Fatal(err)
	}
	var sp []string
	for _, it := range spine {
		sp = append(sp, fmt.Sprintf("%s|%s|%s:%d|%s", it.Kind, it.Name, it.File, it.Line, it.Detail))
	}
	golden(t, "spine.txt", strings.Join(sp, "\n")+"\n")

	cs, err := c.Delta(ctx, snap, src, "2020-01-04T12:00:00Z", snap.Ref)
	if err != nil {
		t.Fatal(err)
	}
	if fmt.Sprint(cs.Added, cs.Modified) != "[issues/ENG-5.md] [issues/ENG-2.md]" {
		t.Fatalf("delta = %+v", cs)
	}
	if ch, err := c.HasChanges(ctx, src, snap.Ref); err != nil || ch {
		t.Fatalf("HasChanges at the pinned ref = %v, %v", ch, err)
	}
	if ch, err := c.HasChanges(ctx, src, "2020-01-04T00:00:00Z"); err != nil || !ch {
		t.Fatalf("HasChanges before the latest update = %v, %v", ch, err)
	}

	bad := src
	bad.SecretValue = "lin_api_wrong"
	if _, err := c.Acquire(ctx, bad, t.TempDir()); err == nil || !strings.Contains(err.Error(), "Authentication required") {
		t.Fatalf("GraphQL error not surfaced: %v", err)
	}
}

func TestLinearCiteURL(t *testing.T) {
	src := core.Source{Type: core.SourceLinear, Location: "https://linear.app/acme/"}
	if got := source.CiteURL(src, "issues/ENG-12.md", 3, 4); got != "https://linear.app/acme/issue/ENG-12" {
		t.Fatalf("CiteURL = %q", got)
	}
	if got := source.CiteURL(src, "status.md", 3, 4); got != "" {
		t.Fatalf("non-issue citation should be plain text, got %q", got)
	}
}
