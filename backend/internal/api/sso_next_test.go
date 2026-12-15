package api

import "testing"

func TestSanitizeNext(t *testing.T) {
	keep := []string{"/", "/spaces", "/spaces/3/pages/9?view=read#intro", "/oauth/authorize?client_id=x"}
	for _, n := range keep {
		if got := sanitizeNext(n); got != n {
			t.Errorf("sanitizeNext(%q) = %q, want it kept", n, got)
		}
	}
	reject := []string{"", "spaces", "//evil.com", "/\\evil.com", "/\\/evil.com", "/\t/evil.com", "/\n/evil.com", "https://evil.com", "/%5Cevil.com\\"}
	for _, n := range reject {
		if got := sanitizeNext(n); got != "/" {
			t.Errorf("sanitizeNext(%q) = %q, want /", n, got)
		}
	}
}
