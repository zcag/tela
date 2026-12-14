package netguard

import (
	"context"
	"errors"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestBlocked(t *testing.T) {
	cases := map[string]bool{
		"127.0.0.1":        true,
		"::1":              true,
		"10.0.0.5":         true,
		"192.168.1.1":      true,
		"172.16.0.1":       true,
		"169.254.169.254":  true,
		"0.0.0.0":          true,
		"0.1.2.3":          true,
		"100.74.161.105":   true,
		"fe80::1":          true,
		"fc00::1":          true,
		"::ffff:127.0.0.1": true,
		"::ffff:10.0.0.1":  true,
		"8.8.8.8":          false,
		"1.1.1.1":          false,
		"93.184.216.34":    false,
		"2606:4700::1111":  false,
	}
	for s, want := range cases {
		if got := Blocked(net.ParseIP(s)); got != want {
			t.Errorf("Blocked(%s) = %v, want %v", s, got, want)
		}
	}
	if !Blocked(nil) {
		t.Error("Blocked(nil) should be true")
	}
}

func TestClientRefusesLoopback(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write([]byte("internal")) }))
	defer srv.Close()
	_, err := Client(2*time.Second, true).Get(srv.URL)
	if !errors.Is(err, ErrBlocked) {
		t.Fatalf("want ErrBlocked, got %v", err)
	}
}

func TestResolvePublic(t *testing.T) {
	ctx := context.Background()
	for _, h := range []string{"127.0.0.1", "localhost", "169.254.169.254", "10.1.2.3", "::1"} {
		if _, err := ResolvePublic(ctx, h); err == nil {
			t.Errorf("ResolvePublic(%q) accepted", h)
		}
	}
	if _, err := ResolvePublic(ctx, "8.8.8.8"); err != nil {
		t.Errorf("ResolvePublic(8.8.8.8) = %v", err)
	}
}
