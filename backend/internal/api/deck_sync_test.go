package api

import (
	"bufio"
	"context"
	"net/http"
	"strings"
	"testing"
	"time"
)

// The Present sync relay delivers an update to the same viewer's other windows of
// the deck (whatever token each was opened with) and to nobody else's.
func TestDeckSync(t *testing.T) {
	ts, d := newWiredServer(t)
	owner := seedUser(t, d, "owner", "ownerpw123", false)
	viewer := seedUser(t, d, "viewer", "viewerpw123", false)
	sp := seedSpace(t, d, "Deck Space", "deck-space", owner)
	seedMember(t, d, sp, viewer, roleViewer)
	var deck int64
	if err := d.QueryRow(`INSERT INTO pages (space_id, title, body, position, props)
	     VALUES ($1, 'D', '# hi', 0, '{"deck":true}') RETURNING id`, sp).Scan(&deck); err != nil {
		t.Fatalf("seed deck: %v", err)
	}
	srv := newServerForTest(t)
	ownerA, ownerB := srv.mintDeckPresentToken(deck, owner), srv.mintDeckPresentToken(deck, owner)
	viewerTok := srv.mintDeckPresentToken(deck, viewer)

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	stream := func(tok string) <-chan string {
		t.Helper()
		req, _ := http.NewRequestWithContext(ctx, http.MethodGet, ts.URL+"/api/deck/sync/"+tok, nil)
		resp, err := http.DefaultClient.Do(req)
		if err != nil || resp.StatusCode != http.StatusOK {
			t.Fatalf("subscribe: %v %v", err, resp)
		}
		out := make(chan string, 4)
		go func() {
			defer resp.Body.Close()
			sc := bufio.NewScanner(resp.Body)
			for sc.Scan() {
				if data, ok := strings.CutPrefix(sc.Text(), "data: "); ok {
					out <- data
				}
			}
		}()
		return out
	}
	post := func(tok, body string) int {
		t.Helper()
		resp, err := http.Post(ts.URL+"/api/deck/sync/"+tok, "text/plain", strings.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if got := resp.Header.Get("Access-Control-Allow-Origin"); got != "*" {
			t.Fatalf("ACAO = %q", got)
		}
		return resp.StatusCode
	}

	ownerStream, viewerStream := stream(ownerB), stream(viewerTok)
	time.Sleep(100 * time.Millisecond)
	if c := post(ownerA, `{"k":"nav","s":{"page":2}}`); c != http.StatusNoContent {
		t.Fatalf("publish: want 204 got %d", c)
	}
	select {
	case got := <-ownerStream:
		if got != `{"k":"nav","s":{"page":2}}` {
			t.Fatalf("relayed %q", got)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("owner's other window got nothing")
	}
	select {
	case got := <-viewerStream:
		t.Fatalf("another viewer received %q", got)
	case <-time.After(300 * time.Millisecond):
	}

	if c := post(ownerA, "not json"); c != http.StatusBadRequest {
		t.Fatalf("non-JSON: want 400 got %d", c)
	}
	if c := post(ownerA+"x", `{}`); c != http.StatusForbidden {
		t.Fatalf("tampered token: want 403 got %d", c)
	}
	if _, err := d.Exec(`DELETE FROM space_members WHERE space_id = $1 AND user_id = $2`, sp, viewer); err != nil {
		t.Fatal(err)
	}
	if c := post(viewerTok, `{}`); c != http.StatusForbidden {
		t.Fatalf("revoked viewer: want 403 got %d", c)
	}
}
