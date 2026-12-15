package api

import (
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestRequestBodyLimitByRoute(t *testing.T) {
	cases := []struct {
		method, path string
		want         int64
	}{
		{"POST", "/api/auth/login", authMaxRequestBody},
		{"POST", "/api/setup", authMaxRequestBody},
		{"PATCH", "/api/pages/7", defaultMaxRequestBody},
		{"POST", "/api/spaces/3/import", importMaxRequestBody},
		{"POST", "/api/pages/7/attachments", davFileMaxBytes() + 1<<20},
		{"PUT", "/api/uploads/tok", davFileMaxBytes() + 1<<20},
		{"PUT", "/dav/space/page.md", davFileMaxBytes() + 1<<20},
	}
	for _, c := range cases {
		if got, _ := requestBodyLimit(httptest.NewRequest(c.method, c.path, nil)); got != c.want {
			t.Errorf("%s %s: limit %d, want %d", c.method, c.path, got, c.want)
		}
	}
}

func TestLimitRequestBodyCapsSize(t *testing.T) {
	var readErr error
	srv := httptest.NewServer(limitRequestBody(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, readErr = io.ReadAll(r.Body)
	})))
	defer srv.Close()
	resp, err := http.Post(srv.URL+"/api/auth/login", "application/json", strings.NewReader(strings.Repeat("a", authMaxRequestBody+1)))
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	var mbe *http.MaxBytesError
	if !errors.As(readErr, &mbe) {
		t.Fatalf("want MaxBytesError, got %v", readErr)
	}
}

func TestLimitRequestBodyTimesOutTrickledBody(t *testing.T) {
	old := bodyReadTimeout
	bodyReadTimeout = 300 * time.Millisecond
	defer func() { bodyReadTimeout = old }()

	errc := make(chan error, 1)
	srv := httptest.NewServer(limitRequestBody(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, err := io.ReadAll(r.Body)
		errc <- err
	})))
	defer srv.Close()

	pr, pw := io.Pipe()
	defer pw.Close()
	go func() {
		pw.Write([]byte("{"))
	}()
	go http.Post(srv.URL+"/api/pages/1", "application/json", pr)

	select {
	case err := <-errc:
		if err == nil {
			t.Fatal("trickled body was read to the end")
		}
	case <-time.After(5 * time.Second):
		t.Fatal("body read did not time out")
	}
}

func TestLimitRequestBodyKeepsContextAfterBody(t *testing.T) {
	old := bodyReadTimeout
	bodyReadTimeout = 200 * time.Millisecond
	defer func() { bodyReadTimeout = old }()

	srv := httptest.NewServer(limitRequestBody(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		io.ReadAll(r.Body)
		time.Sleep(3 * bodyReadTimeout)
		if r.Context().Err() != nil {
			w.WriteHeader(http.StatusTeapot)
		}
	})))
	defer srv.Close()

	resp, err := http.Post(srv.URL+"/api/ask", "application/json", strings.NewReader(`{"q":"x"}`))
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode == http.StatusTeapot {
		t.Fatal("request context was cancelled after the body deadline")
	}
}
