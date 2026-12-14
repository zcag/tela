package api

import (
	"context"
	"html"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/zcag/tela/backend/internal/netguard"
)

// URL unfurl: GET /api/unfurl?url=… returns {url, title} so the editor can
// turn a pasted link into `[title](url)` instead of a bare URL. Session-authed
// (an authenticated convenience that makes an outbound request — never public,
// so it can't be abused as an open SSRF proxy).
//
// SSRF defense (this is fetching ARBITRARY user-supplied URLs, so it can't use
// a host allowlist):
//   - http/https only.
//   - A connect-time Control hook rejects any dial to a private / loopback /
//     link-local / unspecified IP. Checking at dial time (not after a separate
//     LookupIP) closes the DNS-rebinding window.
//   - No redirects followed (a 3xx just yields no title).
//   - Whole-request timeout + a bounded body read (we only need <title>).

const (
	unfurlTimeout      = 6 * time.Second
	unfurlMaxBodyBytes = 512 << 10 // 512 KiB — plenty to reach <title> in <head>
)

var (
	titleRE            = regexp.MustCompile(`(?is)<title[^>]*>(.*?)</title>`)
	unfurlWhitespaceRE = regexp.MustCompile(`\s+`)
)

func newUnfurlClient() *http.Client { return netguard.Client(unfurlTimeout, false) }

type unfurlResponse struct {
	URL   string `json:"url"`
	Title string `json:"title"`
}

func extractTitle(body []byte) string {
	m := titleRE.FindSubmatch(body)
	if m == nil {
		return ""
	}
	t := html.UnescapeString(string(m[1]))
	t = unfurlWhitespaceRE.ReplaceAllString(strings.TrimSpace(t), " ")
	if len(t) > 300 {
		t = t[:300]
	}
	return t
}

// Unfurl handles GET /api/unfurl?url=…
func (s *Server) Unfurl(w http.ResponseWriter, r *http.Request) {
	if _, ok := requireUser(w, r); !ok {
		return
	}
	if !s.allowRateLimit(w, r, "unfurl", s.unfurlLimiter) {
		return
	}
	raw := strings.TrimSpace(r.URL.Query().Get("url"))
	if raw == "" {
		writeError(w, http.StatusBadRequest, "bad_request", "url query param required")
		return
	}
	parsed, err := url.Parse(raw)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
		writeError(w, http.StatusBadRequest, "bad_request", "url must be a valid http(s) URL")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), unfurlTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, parsed.String(), nil)
	if err != nil {
		writeError(w, http.StatusBadRequest, "bad_request", "could not build request")
		return
	}
	req.Header.Set("User-Agent", "tela-unfurl/1.0 (+https://telawiki.com)")
	req.Header.Set("Accept", "text/html,application/xhtml+xml")

	resp, err := newUnfurlClient().Do(req)
	if err != nil {
		// Blocked address, timeout, DNS failure, connection refused — all
		// collapse to "couldn't fetch" so we don't leak network topology.
		writeJSON(w, http.StatusOK, unfurlResponse{URL: raw, Title: ""})
		return
	}
	defer resp.Body.Close()

	title := ""
	if resp.StatusCode == http.StatusOK &&
		strings.Contains(resp.Header.Get("Content-Type"), "html") {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, unfurlMaxBodyBytes))
		title = extractTitle(body)
	}
	writeJSON(w, http.StatusOK, unfurlResponse{URL: raw, Title: title})
}
