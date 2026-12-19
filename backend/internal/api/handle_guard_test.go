package api

import "testing"

func TestReservedHandleCoversLandingRoutes(t *testing.T) {
	for _, h := range []string{"compare", "Alternatives", " mcp ", "pricing", "privacy", "terms", "support", "login", "api"} {
		if !reservedHandle(h) {
			t.Errorf("reservedHandle(%q) = false, want true", h)
		}
	}
	for _, h := range []string{"acme", "compare-team", "alt"} {
		if reservedHandle(h) {
			t.Errorf("reservedHandle(%q) = true, want false", h)
		}
	}
}
