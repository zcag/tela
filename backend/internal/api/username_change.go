package api

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"strings"
	"time"
)

// A username change keeps the old username as an alias of the same user, so
// everything that names them by it keeps working: /{old}/... public URLs
// redirect, poll votes and @mentions still resolve to them, and they can still
// sign in with it. Nobody else can take an alias; its owner can take it back.

const (
	minNewUsernameLen = 2
	maxNewUsernameLen = 39
	evtUsernameChange = "user.username_change"
)

// usernameChangeCooldown limits how often one account can change its username,
// since every change reserves the old username for good.
var usernameChangeCooldown = 24 * time.Hour

// newUsernameRe is the shape of a username chosen from now on: lowercase, and
// starting and ending with a letter or digit, so it fits the public /{handle}
// URL pattern (the proxies' path regex) and the @mention pattern.
var newUsernameRe = regexp.MustCompile(`^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$`)

var allDigitsRe = regexp.MustCompile(`^[0-9]+$`)

// normalizeNewUsername lowercases and trims a requested username (a leading @ is
// dropped) and checks its shape. It does not check availability.
func normalizeNewUsername(raw string) (string, *apiErr) {
	h := strings.ToLower(strings.TrimPrefix(strings.TrimSpace(raw), "@"))
	switch {
	case len(h) < minNewUsernameLen || len(h) > maxNewUsernameLen:
		return "", &apiErr{http.StatusBadRequest, "invalid_username", "username must be 2-39 characters"}
	case !newUsernameRe.MatchString(h):
		return "", &apiErr{http.StatusBadRequest, "invalid_username", "use lowercase letters, digits, '.', '_' or '-', starting and ending with a letter or digit"}
	case allDigitsRe.MatchString(h):
		return "", &apiErr{http.StatusBadRequest, "invalid_username", "username can't be only digits"}
	case strings.HasPrefix(h, "deleted_"), reservedHandle(h):
		return "", &apiErr{http.StatusConflict, "handle_reserved", "that username is reserved"}
	}
	return h, nil
}

// usernameAvailableFor reports why handle can't become userID's username, or nil
// when it can: free, or already theirs (their username or one of their aliases).
func usernameAvailableFor(ctx context.Context, q queryer, userID int64, handle string) *apiErr {
	var taken bool
	err := q.QueryRowContext(ctx, `SELECT
		EXISTS(SELECT 1 FROM users WHERE LOWER(username) = LOWER($1) AND id <> $2) OR
		EXISTS(SELECT 1 FROM username_aliases WHERE LOWER(handle) = LOWER($1) AND user_id <> $2) OR
		EXISTS(SELECT 1 FROM orgs WHERE LOWER(slug) = LOWER($1))`, handle, userID).Scan(&taken)
	if err != nil {
		return &apiErr{http.StatusInternalServerError, "internal", "username availability check failed"}
	}
	if taken {
		return &apiErr{http.StatusConflict, "handle_taken", "that username is taken"}
	}
	return nil
}

// usernameCooldownFor refuses a self-service change within a day of the last
// one, unless handle is one of the user's own former usernames: switching back
// (undoing a typo) reserves nothing new.
func usernameCooldownFor(ctx context.Context, q queryer, userID int64, handle string, changedAt sql.NullString) *apiErr {
	if !changedAt.Valid || changedAt.String <= time.Now().UTC().Add(-usernameChangeCooldown).Format(time.DateTime) {
		return nil
	}
	var own bool
	if err := q.QueryRowContext(ctx,
		`SELECT EXISTS(SELECT 1 FROM username_aliases WHERE user_id = $1 AND LOWER(handle) = LOWER($2))`,
		userID, handle).Scan(&own); err != nil {
		return &apiErr{http.StatusInternalServerError, "internal", "username cooldown check failed"}
	}
	if own {
		return nil
	}
	return &apiErr{http.StatusTooManyRequests, "username_change_too_soon", "you can change your username once a day"}
}

// changeUsernameCore renames userID to raw. withCooldown applies the per-account
// rate limit (self-service); an operator rename skips it. Returns the stored
// username. Renaming to the current username is a no-op.
func changeUsernameCore(ctx context.Context, db *sql.DB, userID int64, raw string, withCooldown bool) (string, *apiErr) {
	handle, ae := normalizeNewUsername(raw)
	if ae != nil {
		return "", ae
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return "", &apiErr{http.StatusInternalServerError, "internal", "begin tx failed"}
	}
	defer tx.Rollback()

	var current string
	var changedAt sql.NullString
	err = tx.QueryRowContext(ctx,
		`SELECT username, username_changed_at FROM users WHERE id = $1 AND is_active = 1 FOR UPDATE`,
		userID).Scan(&current, &changedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return "", &apiErr{http.StatusNotFound, "not_found", "user not found"}
	}
	if err != nil {
		return "", &apiErr{http.StatusInternalServerError, "internal", "lookup user failed"}
	}
	if current == handle {
		return current, nil
	}
	if ae := usernameAvailableFor(ctx, tx, userID, handle); ae != nil {
		return "", ae
	}
	if withCooldown {
		if ae := usernameCooldownFor(ctx, tx, userID, handle, changedAt); ae != nil {
			return "", ae
		}
	}
	if _, err := tx.ExecContext(ctx,
		`DELETE FROM username_aliases WHERE user_id = $1 AND LOWER(handle) = LOWER($2)`, userID, handle); err != nil {
		return "", &apiErr{http.StatusInternalServerError, "internal", "reclaim username failed"}
	}
	// An exact-case alias row belongs to whoever gave the name up first; if
	// that is someone else (a signup that raced their rename), it stays theirs.
	if !strings.EqualFold(current, handle) {
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO username_aliases (handle, user_id) VALUES ($1, $2) ON CONFLICT (handle) DO NOTHING`,
			current, userID); err != nil {
			return "", &apiErr{http.StatusInternalServerError, "internal", "keep old username failed"}
		}
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE users SET username = $1, username_changed_at = $2, updated_at = tela_now() WHERE id = $3`,
		handle, nowStamp(), userID); err != nil {
		if isUniqueConstraintErr(err) {
			return "", &apiErr{http.StatusConflict, "handle_taken", "that username is taken"}
		}
		return "", &apiErr{http.StatusInternalServerError, "internal", "rename failed"}
	}
	if err := tx.Commit(); err != nil {
		return "", &apiErr{http.StatusInternalServerError, "internal", "commit failed"}
	}
	recordEvent(ctx, db, eventInput{
		Type: evtUsernameChange, ActorUserID: &userID, ActorLabel: handle,
		TargetKind: "user", TargetID: &userID, TargetLabel: handle, Detail: current + " -> " + handle,
	})
	return handle, nil
}

// RenameUser is the operator rename (`tela rename-user`): the same change as the
// self-service one, without its cooldown.
func RenameUser(ctx context.Context, db *sql.DB, userID int64, newUsername string) (string, error) {
	handle, ae := changeUsernameCore(ctx, db, userID, newUsername, false)
	if ae != nil {
		return "", ae
	}
	return handle, nil
}

// ChangeMyUsername handles PATCH /api/users/me/username {username}. Like a
// password change it needs a signed-in browser session: an API key or agent
// token can't change the account's sign-in name.
func (s *Server) ChangeMyUsername(w http.ResponseWriter, r *http.Request) {
	u, ok := requireUser(w, r)
	if !ok {
		return
	}
	if _, ok := currentSessionID(w, r); !ok {
		return
	}
	var req struct {
		Username string `json:"username"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "could not parse request body")
		return
	}
	handle, ae := changeUsernameCore(r.Context(), s.DB, u.ID, req.Username, true)
	if ae != nil {
		writeError(w, ae.Status, ae.Code, ae.Message)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"username": handle})
}

// CheckUsernameAvailable handles GET /api/users/me/username/check?username=...,
// the live check behind the rename field: {available, username}, or
// {available: false, code, message} with the codes the rename itself answers.
func (s *Server) CheckUsernameAvailable(w http.ResponseWriter, r *http.Request) {
	u, ok := requireUser(w, r)
	if !ok {
		return
	}
	handle, ae := normalizeNewUsername(r.URL.Query().Get("username"))
	if ae == nil {
		ae = usernameAvailableFor(r.Context(), s.DB, u.ID, handle)
	}
	if ae == nil {
		var changedAt sql.NullString
		if err := s.DB.QueryRowContext(r.Context(),
			`SELECT username_changed_at FROM users WHERE id = $1`, u.ID).Scan(&changedAt); err != nil {
			ae = &apiErr{http.StatusInternalServerError, "internal", "lookup user failed"}
		} else {
			ae = usernameCooldownFor(r.Context(), s.DB, u.ID, handle, changedAt)
		}
	}
	if ae != nil {
		if ae.Status >= 500 {
			writeError(w, ae.Status, ae.Code, ae.Message)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"available": false, "code": ae.Code, "message": ae.Message})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"available": true, "username": handle})
}
