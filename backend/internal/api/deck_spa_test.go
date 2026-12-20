package api

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// Present never runs deck script on tela's origin with the viewer's session: the
// gated route only mints a page+viewer token and redirects; the token route serves
// the SPA in an opaque-origin sandbox, authorized by the token (no cookie needed)
// plus a live re-check of the viewer's access.
func TestDeckPresent(t *testing.T) {
	var sidecarQuery string
	sidecar := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		sidecarQuery = r.URL.RawQuery
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-cache")
		_, _ = io.WriteString(w, "<html>deck</html>")
	}))
	t.Cleanup(sidecar.Close)
	t.Setenv("TELA_DECK_URL", sidecar.URL)

	ts, d := newWiredServer(t)
	owner := seedUser(t, d, "owner", "ownerpw123", false)
	viewer := seedUser(t, d, "viewer", "viewerpw123", false)
	seedUser(t, d, "outsider", "outsiderpw123", false)
	sp := seedSpace(t, d, "Deck Space", "deck-space", owner)
	seedMember(t, d, sp, viewer, roleViewer)
	var deck int64
	if err := d.QueryRow(`INSERT INTO pages (space_id, title, body, position, props)
	     VALUES ($1, 'D', '# hi', 0, '{"deck":true}') RETURNING id`, sp).Scan(&deck); err != nil {
		t.Fatalf("seed deck: %v", err)
	}

	noFollow := func(c *http.Client) *http.Client {
		c.CheckRedirect = func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }
		return c
	}
	anon := noFollow(&http.Client{})
	get := func(c *http.Client, path string) *http.Response {
		t.Helper()
		r, err := c.Get(ts.URL + path)
		if err != nil {
			t.Fatalf("GET %s: %v", path, err)
		}
		r.Body.Close()
		return r
	}
	presentURL := func(c *http.Client, path string) string {
		t.Helper()
		r := get(c, path)
		loc := r.Header.Get("Location")
		if r.StatusCode != http.StatusFound || !strings.HasPrefix(loc, "/api/deck/present/") {
			t.Fatalf("GET %s: want 302 to /api/deck/present/, got %d %q", path, r.StatusCode, loc)
		}
		return loc
	}
	spa := fmt.Sprintf("/api/pages/%d/deck/spa/", deck)

	if r := get(anon, spa); r.StatusCode != http.StatusUnauthorized {
		t.Fatalf("anon gated route: want 401 got %d", r.StatusCode)
	}
	if r := get(noFollow(loginClient(t, ts, "outsider", "outsiderpw123")), spa); r.StatusCode != http.StatusForbidden {
		t.Fatalf("outsider gated route: want 403 got %d", r.StatusCode)
	}

	viewerC := noFollow(loginClient(t, ts, "viewer", "viewerpw123"))
	if loc := presentURL(viewerC, spa+"presenter/2"); !strings.HasSuffix(loc, "/#/presenter/2") {
		t.Fatalf("an old history-mode slide link must become the hash route, got %q", loc)
	}
	loc := presentURL(viewerC, spa)

	// The token alone authorizes, with no cookie, and the response is sandboxed.
	r := get(anon, loc)
	if r.StatusCode != http.StatusOK {
		t.Fatalf("token route: want 200 got %d", r.StatusCode)
	}
	for h, want := range map[string]string{
		"Content-Security-Policy":     deckSandboxCSP,
		"Access-Control-Allow-Origin": "*",
		"Referrer-Policy":             "no-referrer",
	} {
		if got := r.Header.Get(h); got != want {
			t.Fatalf("%s = %q, want %q", h, got, want)
		}
	}
	if strings.Contains(deckSandboxCSP, "allow-same-origin") {
		t.Fatal("the sandbox must not grant allow-same-origin: deck script would get tela's origin back")
	}
	if strings.Contains(sidecarQuery, "base=") {
		t.Fatalf("the SPA build must be path-independent, sidecar got %q", sidecarQuery)
	}

	tok := strings.TrimSuffix(strings.TrimPrefix(loc, "/api/deck/present/"), "/")
	if r := get(anon, "/api/deck/present/"+tok+"x/"); r.StatusCode != http.StatusForbidden {
		t.Fatalf("tampered token: want 403 got %d", r.StatusCode)
	}
	if r := get(anon, "/api/deck/present/"+newServerForTest(t).mintPrintToken(deck)+"/"); r.StatusCode != http.StatusForbidden {
		t.Fatalf("a token minted for another purpose: want 403 got %d", r.StatusCode)
	}

	// Revoking membership kills an already-issued token at once.
	if _, err := d.Exec(`DELETE FROM space_members WHERE space_id = $1 AND user_id = $2`, sp, viewer); err != nil {
		t.Fatal(err)
	}
	if r := get(anon, loc); r.StatusCode != http.StatusForbidden {
		t.Fatalf("revoked viewer's token: want 403 got %d", r.StatusCode)
	}
}

func newServerForTest(t *testing.T) *Server {
	t.Helper()
	return &Server{shareSecret: []byte("tela-test-share-secret-fixed-32-byte!")}
}
