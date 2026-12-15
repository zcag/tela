package source

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"time"

	"github.com/zcag/tela/backend/internal/netguard"
)

// AllowPrivateNetworks reports whether connectors may reach private, loopback
// and overlay addresses. Off by default, since sources are user-supplied; a
// self-hoster whose git or Jira server lives on their own network turns it on
// with TELA_ATLAS_ALLOW_PRIVATE_NETWORKS=true.
func AllowPrivateNetworks() bool {
	v := os.Getenv("TELA_ATLAS_ALLOW_PRIVATE_NETWORKS")
	return v == "true" || v == "1"
}

// MaxResponseBytes caps one API response a connector reads; a page of issues is
// a few MB at most.
const MaxResponseBytes = 32 << 20

// ReadResponse reads a response body, failing rather than buffering past
// MaxResponseBytes.
func ReadResponse(body io.Reader) ([]byte, error) {
	data, err := io.ReadAll(io.LimitReader(body, MaxResponseBytes+1))
	if err == nil && len(data) > MaxResponseBytes {
		return nil, fmt.Errorf("response larger than %d MB", MaxResponseBytes>>20)
	}
	return data, err
}

// HTTPClient is the client connectors use for a source's own URL.
func HTTPClient(timeout time.Duration) *http.Client {
	if AllowPrivateNetworks() {
		return &http.Client{Timeout: timeout}
	}
	return netguard.Client(timeout, true)
}

// PublicAddrs resolves host for a connector that dials outside Go (git), so the
// caller can pin the connection to the checked addresses. It returns nil, nil
// when private networks are allowed.
func PublicAddrs(ctx context.Context, host string) ([]net.IP, error) {
	if AllowPrivateNetworks() {
		return nil, nil
	}
	ips, err := netguard.ResolvePublic(ctx, host)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", host, err)
	}
	return ips, nil
}

// CheckLocation is the save-time check for a source URL: https, with a host that
// does not resolve to a blocked address. A host that does not resolve at all is
// let through; the connector fails on it at run time.
func CheckLocation(ctx context.Context, location string) error {
	u, err := url.Parse(location)
	if err != nil || u.Scheme != "https" || u.Hostname() == "" {
		return errors.New("location must be an https:// URL")
	}
	if AllowPrivateNetworks() {
		return nil
	}
	if _, err := netguard.ResolvePublic(ctx, u.Hostname()); errors.Is(err, netguard.ErrBlocked) {
		return errors.New("location must be a public host")
	}
	return nil
}
