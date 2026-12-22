package api

import (
	"context"
	"net/http"
	"regexp"
	"strings"
)

// Unified-handle guard. Users (users.username), the usernames users have
// changed away from (username_aliases, still theirs) and orgs (orgs.slug) share
// ONE public namespace (/{handle}), so a new handle in any of them must:
//   1. not be a reserved word (a top-level app route would shadow it), and
//   2. not collide with an EXISTING handle anywhere else in it.
// Existing rows are grandfathered: the guard runs on create and rename (signup,
// username change, org create and slug change), never retroactively.

// reservedHandles are top-level paths the SPA, API or marketing landing own; a handle equal
// to one of these would be unreachable (the route shadows it). Kept lowercase;
// reservedHandle compares case-insensitively.
var reservedHandles = map[string]bool{
	"api": true, "login": true, "logout": true, "register": true,
	"settings": true, "spaces": true, "discover": true, "share": true,
	"shared": true, "p": true, "u": true, "dav": true, "oauth": true,
	"admin": true, "public": true, "search": true, "read": true,
	"print": true, "graph": true, "n": true, "assets": true,
	"well-known": true, "metrics": true, "sitemap": true, "favicon": true,
	"robots": true, "verify-email": true, "forgot-password": true,
	"reset-password": true,
	"compare":        true, "alternatives": true, "mcp": true, "pricing": true,
	"privacy": true, "terms": true, "support": true,
	"ws": true, "ask": true, "atlas": true, "f": true, "setup": true,
	"invite": true, "analytics": true, "landing": true, "og": true,
	"index": true, "script": true, "404": true, "glama": true, "_brand": true,
}

// fileLikeHandle matches handles shaped like a file the proxy or SPA serves at
// the root (/openapi.json, /favicon.ico, /sitemap-public.xml, ...).
var fileLikeHandle = regexp.MustCompile(`(?i)\.(json|xml|txt|html?|ico|png|svg|js|css|webmanifest|map)$`)

// reservedHandle reports whether h is a reserved top-level word that cannot be
// used as a user/org handle.
func reservedHandle(h string) bool {
	h = strings.ToLower(strings.TrimSpace(h))
	return reservedHandles[h] || fileLikeHandle.MatchString(h)
}

// usernameTaken reports whether a user owns this handle, as their username or as
// one they gave up (an alias stays theirs).
func usernameTaken(ctx context.Context, q queryer, handle string) (bool, error) {
	var taken bool
	err := q.QueryRowContext(ctx, `SELECT
		EXISTS(SELECT 1 FROM users WHERE LOWER(username) = LOWER($1)) OR
		EXISTS(SELECT 1 FROM username_aliases WHERE LOWER(handle) = LOWER($1))`, handle).Scan(&taken)
	return taken, err
}

// newUsernameClash is the probe for a username a new account asks for: an org
// slug, a username another user has changed away from (still theirs), or a
// username differing only in case from an existing one (the INSERT's UNIQUE
// constraint is case-sensitive and catches only the exact match).
func newUsernameClash(ctx context.Context, q queryer, handle string) (bool, error) {
	var taken bool
	err := q.QueryRowContext(ctx, `SELECT
		EXISTS(SELECT 1 FROM orgs WHERE LOWER(slug) = LOWER($1)) OR
		EXISTS(SELECT 1 FROM username_aliases WHERE LOWER(handle) = LOWER($1)) OR
		EXISTS(SELECT 1 FROM users WHERE LOWER(username) = LOWER($1) AND username <> $1)`, handle).Scan(&taken)
	return taken, err
}

// orgSlugTaken reports whether an existing org already owns this handle.
func orgSlugTaken(ctx context.Context, q queryer, handle string) (bool, error) {
	var n int
	err := q.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM orgs WHERE LOWER(slug) = LOWER($1)`, handle).Scan(&n)
	return n > 0, err
}

// checkHandleAvailable validates a NEW handle against the reserved list and the
// OTHER namespace. otherTaken is the namespace-crossing collision probe (for a
// new username: orgSlugTaken; for a new org slug: usernameTaken). Returns an
// *apiErr (409/500) the caller writes, or nil when the handle is free. The same
// namespace's own uniqueness is left to the INSERT's UNIQUE constraint.
func checkHandleAvailable(ctx context.Context, handle string, otherTaken func(context.Context, queryer, string) (bool, error), q queryer) *apiErr {
	if reservedHandle(handle) {
		return &apiErr{http.StatusConflict, "handle_reserved", "that handle is reserved and cannot be used"}
	}
	taken, err := otherTaken(ctx, q, handle)
	if err != nil {
		return &apiErr{http.StatusInternalServerError, "internal", "handle availability check failed"}
	}
	if taken {
		return &apiErr{http.StatusConflict, "handle_taken", "that handle is already in use"}
	}
	return nil
}

// formerUsernames lists the usernames userID has changed away from.
func formerUsernames(ctx context.Context, q queryer, userID int64) ([]string, error) {
	rows, err := q.QueryContext(ctx, `SELECT handle FROM username_aliases WHERE user_id = $1`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var h string
		if err := rows.Scan(&h); err != nil {
			return nil, err
		}
		out = append(out, h)
	}
	return out, rows.Err()
}

// handleUnavailable reports whether a generated username can't be used: it is
// reserved, or a user (now or formerly) or an org already has it.
func handleUnavailable(ctx context.Context, q queryer, handle string) (bool, error) {
	if reservedHandle(handle) || strings.HasPrefix(strings.ToLower(handle), "deleted_") {
		return true, nil
	}
	if taken, err := usernameTaken(ctx, q, handle); err != nil || taken {
		return taken, err
	}
	return orgSlugTaken(ctx, q, handle)
}
