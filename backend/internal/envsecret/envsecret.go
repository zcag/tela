// Package envsecret refuses secrets left at the sample values shipped in
// deploy/.env.example: those are public, so anything signed or sealed with one
// can be forged or opened by anyone who has read the repository.
package envsecret

import (
	"fmt"
	"strings"
)

// Check returns an error when the env var name holds a sample value.
func Check(name, value string) error {
	if strings.HasPrefix(value, "replace-me") {
		return fmt.Errorf("%s is set to the public sample value from .env.example: set it to `openssl rand -hex 32`, or unset it to use a generated one", name)
	}
	return nil
}
