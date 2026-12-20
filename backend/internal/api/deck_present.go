package api

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"path"
	"strings"
	"time"

	"github.com/zcag/tela/backend/internal/models"
)

// Present: the live Slidev SPA. A deck body is a Vue SFC per slide, so it can
// carry script (<script setup>, onerror=, v-html, ...) that runs in whoever opens
// it. It must never run on tela's origin, where it would act with the viewer's
// session. So the SPA is served:
//
//   - under /api/deck/present/{token}/, authorized by the token in the path, never
//     by the session cookie;
//   - with `Content-Security-Policy: sandbox` minus allow-same-origin, so the
//     document gets an opaque origin: a same-origin fetch from deck script carries
//     no cookie and cannot read tela's responses, and tela's storage is out of reach.
//
// The sidecar builds the SPA path-independent (relative base, hash router), so the
// token can live in the path without a rebuild per token, and injects an in-memory
// localStorage/sessionStorage (Slidev reads them at boot; an opaque origin throws).
// Module scripts from an opaque origin are CORS requests, hence ACAO: *; the token
// is the only secret, so that grants nothing more.
//
// The session-gated route (/api/pages/{id}/deck/spa/) and the public one only mint
// a token and redirect, so existing Present links keep working.

const deckPresentTTL = 12 * time.Hour
const deckPresentPurpose = "tela-deck-present-v1"

const deckSandboxCSP = "sandbox allow-scripts allow-popups allow-forms allow-modals allow-downloads allow-presentation"

// deckPresentToken: P = page, U = viewer (0 = public-space viewer), E = expiry.
// The viewer's access is re-checked on every request, so revoking membership or
// unpublishing a space takes effect at once, not at expiry.
type deckPresentToken struct {
	P int64 `json:"p"`
	U int64 `json:"u"`
	E int64 `json:"e"`
}

func (s *Server) mintDeckPresentToken(pageID, userID int64) string {
	payload, _ := json.Marshal(deckPresentToken{P: pageID, U: userID, E: time.Now().Add(deckPresentTTL).Unix()})
	return signToken(s.tokenKey(deckPresentPurpose), payload)
}

func (s *Server) verifyDeckPresentToken(tok string) (deckPresentToken, bool) {
	payload, ok := openToken(s.tokenKey(deckPresentPurpose), tok)
	if !ok {
		return deckPresentToken{}, false
	}
	var t deckPresentToken
	if err := json.Unmarshal(payload, &t); err != nil || time.Now().Unix() > t.E {
		return deckPresentToken{}, false
	}
	return t, true
}

// redirectToDeckPresent sends the browser to the sandboxed SPA. A trailing route
// from the old history-mode URLs (".../deck/spa/3", ".../presenter/2") becomes the
// hash route, so a link to a slide still opens on it.
func (s *Server) redirectToDeckPresent(w http.ResponseWriter, r *http.Request, pageID, userID int64) {
	loc := "/api/deck/present/" + s.mintDeckPresentToken(pageID, userID) + "/"
	if route := strings.Trim(r.PathValue("path"), "/"); route != "" && path.Ext(route) == "" {
		loc += "#/" + route
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	http.Redirect(w, r, loc, http.StatusFound)
}

// ServePageDeckSPA (GET /api/pages/{id}/deck/spa/{path...}): membership-gated.
func (s *Server) ServePageDeckSPA(w http.ResponseWriter, r *http.Request) {
	p, ok := s.requirePageRead(w, r)
	if !ok {
		return
	}
	u, ok := requireUser(w, r)
	if !ok {
		return
	}
	s.redirectToDeckPresent(w, r, p.ID, u.ID)
}

// ServePublicDeckSPA (GET /api/public/spaces/{id}/pages/{page_id}/deck/spa/{path...}):
// PUBLIC, self-authenticating on space visibility=public (publicSpacePage).
func (s *Server) ServePublicDeckSPA(w http.ResponseWriter, r *http.Request) {
	p, ok := s.publicSpacePage(w, r)
	if !ok {
		return
	}
	if !isDeckBag(p.Props) {
		writeError(w, http.StatusNotFound, "not_found", "not a deck")
		return
	}
	s.redirectToDeckPresent(w, r, p.ID, 0)
}

// ServeDeckPresent (GET /api/deck/present/{token}/{path...}): public path,
// self-authenticating on the token plus a live access check.
func (s *Server) ServeDeckPresent(w http.ResponseWriter, r *http.Request) {
	t, ok := s.verifyDeckPresentToken(r.PathValue("token"))
	if !ok {
		writeError(w, http.StatusForbidden, "forbidden", "this Present link has expired, open the deck again")
		return
	}
	p, err := s.deckPresentPage(r, t)
	if err != nil {
		writeError(w, http.StatusForbidden, "forbidden", "no access")
		return
	}
	resp, err := deckSPA(r.Context(), p.Body, s.deckThemeConfig(r.Context(), p), r.PathValue("path"))
	if err != nil {
		writeError(w, http.StatusBadGateway, "deck_unavailable", "deck service unavailable")
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		writeDeckSPAError(w, resp.StatusCode)
		return
	}
	h := w.Header()
	h.Set("Content-Type", resp.Header.Get("Content-Type"))
	h.Set("Cache-Control", "private, no-cache")
	if cc := resp.Header.Get("Cache-Control"); strings.Contains(cc, "immutable") {
		h.Set("Cache-Control", "private, max-age=31536000, immutable")
	}
	h.Set("Content-Security-Policy", deckSandboxCSP)
	h.Set("Access-Control-Allow-Origin", "*")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("X-Robots-Tag", "noindex")
	h.Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(http.StatusOK)
	_, _ = io.Copy(w, resp.Body)
}

var errDeckPresentDenied = errors.New("deck present denied")

// deckPresentPage loads the token's page and re-checks that its viewer may still
// read it: a member of the space, or (U = 0) the space is still public and the
// page published.
func (s *Server) deckPresentPage(r *http.Request, t deckPresentToken) (models.Page, error) {
	ctx := r.Context()
	p, err := selectPageByID(ctx, s.DB, t.P)
	if err != nil {
		return models.Page{}, err
	}
	if !isDeckBag(p.Props) {
		return models.Page{}, errDeckPresentDenied
	}
	if t.U != 0 {
		if _, err := spaceRole(ctx, s.DB, t.U, p.SpaceID); err != nil {
			return models.Page{}, err
		}
		return p, nil
	}
	sp, err := selectSpaceByID(ctx, s.DB, p.SpaceID)
	if errors.Is(err, sql.ErrNoRows) || (err == nil && (sp.Visibility != spaceVisibilityPublic || p.Status != pageStatusPublished)) {
		return models.Page{}, fmt.Errorf("%w: not public", errDeckPresentDenied)
	}
	return p, err
}
