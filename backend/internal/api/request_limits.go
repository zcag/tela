package api

import (
	"io"
	"net/http"
	"strings"
	"time"
)

// Every request body is capped and must arrive within a deadline, so neither a
// huge body nor one trickled in a byte at a time can tie up memory, disk or a
// connection. Handlers with a tighter limit of their own still apply it.
const (
	authMaxRequestBody    = 64 << 10
	defaultMaxRequestBody = 8 << 20
	importMaxRequestBody  = 256 << 20
)

var (
	bodyReadTimeout      = 2 * time.Minute
	largeBodyReadTimeout = 30 * time.Minute
)

func requestBodyLimit(r *http.Request) (int64, time.Duration) {
	p := r.URL.Path
	switch {
	case strings.HasPrefix(p, "/api/auth/") || strings.HasPrefix(p, "/api/setup"):
		return authMaxRequestBody, bodyReadTimeout
	case strings.HasPrefix(p, "/dav/") || strings.HasPrefix(p, "/api/uploads/") ||
		(r.Method == http.MethodPost && strings.HasPrefix(p, "/api/pages/") && strings.HasSuffix(p, "/attachments")):
		return davFileMaxBytes() + 1<<20, largeBodyReadTimeout
	case r.Method == http.MethodPost && strings.HasPrefix(p, "/api/spaces/") && strings.HasSuffix(p, "/import"):
		return importMaxRequestBody, largeBodyReadTimeout
	}
	return defaultMaxRequestBody, bodyReadTimeout
}

func limitRequestBody(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Body == nil || r.Body == http.NoBody || r.Header.Get("Upgrade") != "" {
			next.ServeHTTP(w, r)
			return
		}
		max, timeout := requestBodyLimit(r)
		rc := http.NewResponseController(w)
		if rc.SetReadDeadline(time.Now().Add(timeout)) == nil {
			r.Body = &deadlineBody{ReadCloser: http.MaxBytesReader(w, r.Body, max), rc: rc}
		} else {
			r.Body = http.MaxBytesReader(w, r.Body, max)
		}
		next.ServeHTTP(w, r)
	})
}

// deadlineBody lifts the read deadline once the body is consumed: net/http
// cancels the request's context when a read deadline expires after that, which
// would cut off a handler still streaming its response.
type deadlineBody struct {
	io.ReadCloser
	rc   *http.ResponseController
	done bool
}

func (b *deadlineBody) Read(p []byte) (int, error) {
	n, err := b.ReadCloser.Read(p)
	if err != nil && !b.done {
		b.done = true
		_ = b.rc.SetReadDeadline(time.Time{})
	}
	return n, err
}
