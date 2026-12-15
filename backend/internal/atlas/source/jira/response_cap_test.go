package jira

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/zcag/tela/backend/internal/atlas/core"
	"github.com/zcag/tela/backend/internal/atlas/source"
)

func TestOversizedResponseIsRefused(t *testing.T) {
	chunk := bytes.Repeat([]byte("x"), 1<<20)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		for i := 0; i <= source.MaxResponseBytes>>20; i++ {
			if _, err := w.Write(chunk); err != nil {
				return
			}
		}
	}))
	defer srv.Close()

	_, err := NewWithBase(srv.URL).HasChanges(context.Background(), core.Source{Subpath: "ANY"}, "2020-01-01T00:00:00Z")
	if err == nil || !strings.Contains(err.Error(), "response larger than") {
		t.Fatalf("want a size refusal, got %v", err)
	}
}
