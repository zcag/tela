package api

import (
	"context"
	"testing"
)

func TestResolveShareSecretRefusesSampleValue(t *testing.T) {
	t.Setenv("TELA_SHARE_SECRET", "replace-me-with-openssl-rand-hex-32")
	if _, err := resolveShareSecret(context.Background(), nil); err == nil {
		t.Fatal("sample TELA_SHARE_SECRET accepted")
	}
	t.Setenv("TELA_SHARE_SECRET", "a3f9c1e7b5d2084f6a1c3e5b7d9f0a2c4e6b8d0f1a3c5e7b9d1f3a5c7e9b1d3f")
	if b, err := resolveShareSecret(context.Background(), nil); err != nil || len(b) == 0 {
		t.Fatalf("real secret: %v", err)
	}
}
