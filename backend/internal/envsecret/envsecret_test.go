package envsecret

import "testing"

func TestCheck(t *testing.T) {
	for _, v := range []string{"replace-me-with-openssl-rand-hex-32", "replace-me-with-a-strong-password"} {
		if Check("X", v) == nil {
			t.Errorf("Check(%q) accepted a sample value", v)
		}
	}
	if err := Check("X", "8f3a0c5e1b7d9f2a4c6e8b0d1f3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e3b5d7f9a"); err != nil {
		t.Errorf("real secret rejected: %v", err)
	}
}
