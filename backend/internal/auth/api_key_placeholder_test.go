package auth

import (
	"context"
	"errors"
	"testing"
)

type unusedStore struct{}

func (unusedStore) GetOrInitSecret(context.Context, string, int) ([]byte, error) {
	return nil, errors.New("store must not be reached")
}

func TestInitAPIKeySecretRefusesSampleValue(t *testing.T) {
	t.Setenv("TELA_API_KEY_SECRET", "replace-me-with-openssl-rand-hex-32")
	if err := InitAPIKeySecret(context.Background(), unusedStore{}); err == nil {
		t.Fatal("sample TELA_API_KEY_SECRET accepted")
	}
}
