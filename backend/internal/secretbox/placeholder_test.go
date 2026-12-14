package secretbox

import (
	"context"
	"errors"
	"testing"
)

type unusedStore struct{}

func (unusedStore) GetOrInitSecret(context.Context, string, int) ([]byte, error) {
	return nil, errors.New("store must not be reached")
}

func TestInitRefusesSampleValue(t *testing.T) {
	t.Setenv(EnvKey, "replace-me-with-openssl-rand-hex-32")
	if err := Init(context.Background(), unusedStore{}); err == nil {
		t.Fatal("sample TELA_CREDENTIAL_KEY accepted")
	}
}
