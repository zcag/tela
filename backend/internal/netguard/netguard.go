// Package netguard keeps outbound requests to user-supplied URLs off internal
// networks. The check runs on the concrete IP being dialed (after DNS), so it
// also covers DNS rebinding and every redirect hop.
package netguard

import (
	"context"
	"errors"
	"net"
	"net/http"
	"net/netip"
	"syscall"
	"time"
)

var ErrBlocked = errors.New("address is not publicly routable")

var blockedPrefixes = []netip.Prefix{
	netip.MustParsePrefix("0.0.0.0/8"),
	netip.MustParsePrefix("100.64.0.0/10"),
	netip.MustParsePrefix("192.0.0.0/24"),
	netip.MustParsePrefix("198.18.0.0/15"),
	netip.MustParsePrefix("240.0.0.0/4"),
	netip.MustParsePrefix("64:ff9b:1::/48"),
}

// Blocked reports whether dialing ip could reach loopback, private, link-local
// (cloud metadata included), CGNAT/overlay or otherwise non-public space.
func Blocked(ip net.IP) bool {
	if ip == nil || ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() ||
		ip.IsLinkLocalMulticast() || ip.IsInterfaceLocalMulticast() || ip.IsMulticast() || ip.IsUnspecified() {
		return true
	}
	addr, ok := netip.AddrFromSlice(ip)
	if !ok {
		return true
	}
	addr = addr.Unmap()
	for _, p := range blockedPrefixes {
		if p.Contains(addr) {
			return true
		}
	}
	return false
}

func control(_, address string, _ syscall.RawConn) error {
	host, _, err := net.SplitHostPort(address)
	if err != nil || Blocked(net.ParseIP(host)) {
		return ErrBlocked
	}
	return nil
}

// Dialer refuses any connection to a blocked address.
func Dialer(timeout time.Duration) *net.Dialer {
	return &net.Dialer{Timeout: timeout, Control: control}
}

// Client is an http.Client whose every dial, redirects included, refuses
// blocked addresses. Environment proxies are ignored (a proxy would dial for us).
func Client(timeout time.Duration, followRedirects bool) *http.Client {
	c := &http.Client{
		Timeout: timeout,
		Transport: &http.Transport{
			DialContext:           Dialer(timeout).DialContext,
			Proxy:                 nil,
			TLSHandshakeTimeout:   timeout,
			ResponseHeaderTimeout: timeout,
		},
	}
	if !followRedirects {
		c.CheckRedirect = func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }
	}
	return c
}

// ResolvePublic resolves host and fails if it has no address or any address is
// blocked. A literal IP is checked as is.
func ResolvePublic(ctx context.Context, host string) ([]net.IP, error) {
	if ip := net.ParseIP(host); ip != nil {
		if Blocked(ip) {
			return nil, ErrBlocked
		}
		return []net.IP{ip}, nil
	}
	addrs, err := net.DefaultResolver.LookupIPAddr(ctx, host)
	if err != nil {
		return nil, err
	}
	if len(addrs) == 0 {
		return nil, ErrBlocked
	}
	ips := make([]net.IP, 0, len(addrs))
	for _, a := range addrs {
		if Blocked(a.IP) {
			return nil, ErrBlocked
		}
		ips = append(ips, a.IP)
	}
	return ips, nil
}
