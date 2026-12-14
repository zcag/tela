package jira

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/zcag/tela/backend/internal/atlas/core"
)

func TestSourceLocationCannotReachInternalHosts(t *testing.T) {
	const secret = "INTERNAL-BODY-should-never-leak"
	hit := false
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hit = true
		w.WriteHeader(http.StatusForbidden)
		w.Write([]byte(secret))
	}))
	defer srv.Close()

	src := core.Source{Location: srv.URL + "/internal/admin?x=", Subpath: "ANY"}
	_, err := New().HasChanges(context.Background(), src, "2020-01-01T00:00:00Z")
	if err == nil || strings.Contains(err.Error(), "should-never-leak") || hit {
		t.Fatalf("internal host was reached: hit=%v err=%v", hit, err)
	}
	if !strings.Contains(err.Error(), "not publicly routable") {
		t.Fatalf("want a refusal, got %v", err)
	}

	t.Setenv("TELA_ATLAS_ALLOW_PRIVATE_NETWORKS", "true")
	if _, err := New().HasChanges(context.Background(), src, "2020-01-01T00:00:00Z"); !hit {
		t.Fatalf("opt-in should allow private hosts, got %v", err)
	}
}
