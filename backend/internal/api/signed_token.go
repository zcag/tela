package api

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"strings"
)

// Stateless capability tokens: base64url(payload) "." base64url(HMAC). Each use
// derives its own key from the share secret by purpose, so a token minted for one
// purpose never verifies for another. Expiry lives in the payload and is checked
// by the caller, since each purpose encodes its payload differently.

func (s *Server) tokenKey(purpose string) []byte {
	h := hmac.New(sha256.New, s.shareSecret)
	h.Write([]byte(purpose))
	return h.Sum(nil)
}

func signToken(key, payload []byte) string {
	mac := hmac.New(sha256.New, key)
	mac.Write(payload)
	return base64.RawURLEncoding.EncodeToString(payload) + "." +
		base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

func openToken(key []byte, tok string) ([]byte, bool) {
	enc, encSig, ok := strings.Cut(tok, ".")
	if !ok {
		return nil, false
	}
	payload, err := base64.RawURLEncoding.DecodeString(enc)
	if err != nil {
		return nil, false
	}
	sig, err := base64.RawURLEncoding.DecodeString(encSig)
	if err != nil {
		return nil, false
	}
	mac := hmac.New(sha256.New, key)
	mac.Write(payload)
	if !hmac.Equal(sig, mac.Sum(nil)) {
		return nil, false
	}
	return payload, true
}
