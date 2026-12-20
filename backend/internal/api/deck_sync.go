package api

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"sync"
	"time"
)

// Present sync. Slidev keeps a presenter window and an audience window in step
// over a BroadcastChannel, but each sandboxed Present document has its own opaque
// origin, so no two of them ever share one. The sidecar's setup file registers a
// Slidev sync method (addSyncMethod) that sends state here instead:
//
//	GET  /api/deck/sync/{token}  SSE stream of the other windows' updates
//	POST /api/deck/sync/{token}  one update, relayed to every subscriber
//
// The channel is the deck + the viewer, so all of one member's windows of a deck
// (any device) stay in step and nobody else's do. A public viewer has no identity,
// so its channel is the token itself. The server relays opaque payloads and never
// stores them. POST bodies are text/plain and the stream is a plain GET, so neither
// triggers a CORS preflight from the sandbox's null origin.

const (
	deckSyncMaxBody      = 64 << 10
	deckSyncMaxPerKey    = 16
	deckSyncSubscriberQ  = 64
	deckSyncPingInterval = 25 * time.Second
)

type deckSyncHub struct {
	mu   sync.Mutex
	subs map[string]map[chan []byte]struct{}
}

func (h *deckSyncHub) subscribe(key string) (chan []byte, func(), bool) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.subs == nil {
		h.subs = map[string]map[chan []byte]struct{}{}
	}
	if len(h.subs[key]) >= deckSyncMaxPerKey {
		return nil, nil, false
	}
	if h.subs[key] == nil {
		h.subs[key] = map[chan []byte]struct{}{}
	}
	ch := make(chan []byte, deckSyncSubscriberQ)
	h.subs[key][ch] = struct{}{}
	return ch, func() {
		h.mu.Lock()
		defer h.mu.Unlock()
		delete(h.subs[key], ch)
		if len(h.subs[key]) == 0 {
			delete(h.subs, key)
		}
	}, true
}

// publish never blocks: a subscriber too slow to drain its queue misses updates,
// and the next one carries the full state anyway.
func (h *deckSyncHub) publish(key string, msg []byte) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for ch := range h.subs[key] {
		select {
		case ch <- msg:
		default:
		}
	}
}

// deckSyncKey verifies the token and the viewer's current access, then names the
// channel. ok=false means the response is written.
func (s *Server) deckSyncKey(w http.ResponseWriter, r *http.Request) (string, bool) {
	w.Header().Set("Access-Control-Allow-Origin", "*")
	tok := r.PathValue("token")
	t, ok := s.verifyDeckPresentToken(tok)
	if !ok {
		writeError(w, http.StatusForbidden, "forbidden", "this Present link has expired, open the deck again")
		return "", false
	}
	if _, err := s.deckPresentPage(r, t); err != nil {
		writeError(w, http.StatusForbidden, "forbidden", "no access")
		return "", false
	}
	if t.U == 0 {
		return "tok:" + tok, true
	}
	return fmt.Sprintf("%d:%d", t.P, t.U), true
}

// DeckSyncStream (GET /api/deck/sync/{token}).
func (s *Server) DeckSyncStream(w http.ResponseWriter, r *http.Request) {
	key, ok := s.deckSyncKey(w, r)
	if !ok {
		return
	}
	ch, leave, ok := s.deckSync.subscribe(key)
	if !ok {
		writeError(w, http.StatusTooManyRequests, "too_many_windows", "too many windows are presenting this deck")
		return
	}
	defer leave()
	sse, ok := newSSEWriter(w)
	if !ok {
		writeError(w, http.StatusInternalServerError, "internal", "streaming unsupported")
		return
	}
	ping := time.NewTicker(deckSyncPingInterval)
	defer ping.Stop()
	for {
		select {
		case <-r.Context().Done():
			return
		case msg := <-ch:
			if sse.event("message", json.RawMessage(msg)) != nil {
				return
			}
		case <-ping.C:
			if _, err := io.WriteString(w, ": ping\n\n"); err != nil {
				return
			}
			sse.fl.Flush()
		}
	}
}

// DeckSyncPublish (POST /api/deck/sync/{token}).
func (s *Server) DeckSyncPublish(w http.ResponseWriter, r *http.Request) {
	key, ok := s.deckSyncKey(w, r)
	if !ok {
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, deckSyncMaxBody))
	if err != nil || !json.Valid(body) {
		writeError(w, http.StatusBadRequest, "bad_request", "body must be JSON under 64 KB")
		return
	}
	s.deckSync.publish(key, body)
	w.WriteHeader(http.StatusNoContent)
}
