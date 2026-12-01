package api

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/zcag/tela/backend/internal/auth"
	"github.com/zcag/tela/backend/internal/models"
)

// commentReactionEmoji is the fixed reaction palette. A closed set, as GitHub
// and Linear do it: reactions are a quick signal ("seen", "agree", "done"),
// and a free-form field would turn them into a second comment channel.
var commentReactionEmoji = []string{"👍", "✅", "👀", "🎉", "❤️", "🤔"}

func validReaction(e string) bool {
	for _, x := range commentReactionEmoji {
		if x == e {
			return true
		}
	}
	return false
}

// attachReactions loads every reaction on a page's comments in one query and
// hangs them on the matching rows, emoji in palette order.
func (s *Server) attachReactions(ctx context.Context, pageID int64, comments []models.Comment) error {
	rows, err := s.DB.QueryContext(ctx, `
		SELECT r.comment_id, r.emoji, u.username
		  FROM comment_reactions r
		  JOIN comments c ON c.id = r.comment_id
		  JOIN users u ON u.id = r.user_id
		 WHERE c.page_id = $1
		 ORDER BY r.created_at, u.username`, pageID)
	if err != nil {
		return err
	}
	defer rows.Close()
	byComment := map[int64]map[string][]string{}
	for rows.Next() {
		var id int64
		var emoji, user string
		if err := rows.Scan(&id, &emoji, &user); err != nil {
			return err
		}
		if byComment[id] == nil {
			byComment[id] = map[string][]string{}
		}
		byComment[id][emoji] = append(byComment[id][emoji], user)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	for i := range comments {
		m := byComment[comments[i].ID]
		for _, e := range commentReactionEmoji {
			if users := m[e]; len(users) > 0 {
				comments[i].Reactions = append(comments[i].Reactions, models.CommentReaction{Emoji: e, Users: users})
			}
		}
	}
	return nil
}

// commentForAction loads a live comment and checks the caller may act on its
// page (api-key scope, membership, editor+), the shared gate of the actions here.
func (s *Server) commentForAction(ctx context.Context, u *auth.User, k *auth.APIKey, id int64) (models.Comment, models.Page, *apiErr) {
	c, err := selectCommentByID(ctx, s.DB, id)
	if errors.Is(err, sql.ErrNoRows) {
		return c, models.Page{}, &apiErr{http.StatusNotFound, "comment_not_found", "comment not found"}
	}
	if err != nil {
		return c, models.Page{}, &apiErr{http.StatusInternalServerError, "internal", "lookup comment failed"}
	}
	var deleted sql.NullString
	if err := s.DB.QueryRowContext(ctx, `SELECT deleted_at FROM comments WHERE id = $1`, id).Scan(&deleted); err != nil || deleted.Valid {
		return c, models.Page{}, &apiErr{http.StatusNotFound, "comment_not_found", "comment not found"}
	}
	page, err := selectPageByID(ctx, s.DB, c.PageID)
	if err != nil {
		return c, page, &apiErr{http.StatusInternalServerError, "internal", "lookup page failed"}
	}
	if ae := s.commentSpaceAccess(ctx, u, k, page.SpaceID); ae != nil {
		return c, page, ae
	}
	return c, page, nil
}

// ToggleCommentReaction adds the caller's emoji to a comment, or removes it if
// they had already left it. Returns the comment with its reactions.
func (s *Server) ToggleCommentReaction(w http.ResponseWriter, r *http.Request) {
	id, ok := parseIDParam(w, r, "id")
	if !ok {
		return
	}
	u, ok := requireUser(w, r)
	if !ok {
		return
	}
	var req struct {
		Emoji string `json:"emoji"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || !validReaction(req.Emoji) {
		writeError(w, http.StatusBadRequest, "bad_request", "emoji must be one of "+strings.Join(commentReactionEmoji, " "))
		return
	}
	k, _ := auth.APIKeyFromContext(r.Context())
	ctx := r.Context()
	c, _, ae := s.commentForAction(ctx, u, k, id)
	if ae != nil {
		writeError(w, ae.Status, ae.Code, ae.Message)
		return
	}
	res, err := s.DB.ExecContext(ctx,
		`DELETE FROM comment_reactions WHERE comment_id = $1 AND user_id = $2 AND emoji = $3`, id, u.ID, req.Emoji)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "toggle reaction failed")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		if _, err := s.DB.ExecContext(ctx,
			`INSERT INTO comment_reactions (comment_id, user_id, emoji) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
			id, u.ID, req.Emoji); err != nil {
			writeError(w, http.StatusInternalServerError, "internal", "toggle reaction failed")
			return
		}
	}
	one := []models.Comment{c}
	if err := s.attachReactions(ctx, c.PageID, one); err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "load reactions failed")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"comment": one[0]})
}

// ApplyCommentSuggestion handles POST /api/comments/{id}/apply.
func (s *Server) ApplyCommentSuggestion(w http.ResponseWriter, r *http.Request) {
	id, ok := parseIDParam(w, r, "id")
	if !ok {
		return
	}
	u, ok := requireUser(w, r)
	if !ok {
		return
	}
	// {force:true} applies even while the page is open in someone's editor.
	var req struct {
		Force bool `json:"force"`
	}
	_ = json.NewDecoder(r.Body).Decode(&req)
	k, _ := auth.APIKeyFromContext(r.Context())
	c, p, ae := s.applySuggestionCore(r.Context(), u, k, id, req.Force)
	if ae != nil {
		writeError(w, ae.Status, ae.Code, ae.Message)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"comment": c, "page_version": p.Version})
}

// applySuggestionCore swaps a root comment's anchored passage for its
// suggestion in the page body, then marks the suggestion applied and resolves
// the thread. The anchor is the page's PLAIN text, so it is replaced only where
// it occurs exactly once in the markdown; a passage that was since edited, or
// that spans formatting, is refused with a conflict for a person to apply by
// hand, never guessed at.
//
// While the page is open in an editor, applying would reload that editor and
// can drop its last unsaved keystrokes, so it is refused with
// page_being_edited unless the caller forces it (a person, after seeing that).
func (s *Server) applySuggestionCore(ctx context.Context, u *auth.User, k *auth.APIKey, id int64, force bool) (models.Comment, models.Page, *apiErr) {
	c, page, ae := s.commentForAction(ctx, u, k, id)
	if ae != nil {
		return c, page, ae
	}
	switch {
	case c.Suggestion == nil:
		return c, page, &apiErr{http.StatusBadRequest, "bad_request", "this comment has no suggestion"}
	case c.SuggestionAppliedAt != nil:
		return c, page, &apiErr{http.StatusConflict, "suggestion_applied", "this suggestion was already applied"}
	case c.AnchorExact == nil || *c.AnchorExact == "":
		return c, page, &apiErr{http.StatusBadRequest, "bad_request", "this comment has no anchored passage"}
	}
	// Connections, not people: one person with two tabs is two, so no count.
	if s.rooms.liveEditors(page.ID) > 0 && !force {
		return c, page, &apiErr{http.StatusConflict, "page_being_edited",
			"This page is open in the editor right now. Applying reloads it there, which can lose the last second of typing"}
	}
	exact := *c.AnchorExact
	// The anchor is what the reader sees; the body is markdown. Replace only when
	// the passage is unique in BOTH: once in the markdown (so we know which bytes
	// to swap) and once in the visible text (so that occurrence is the one the
	// comment is on, not a lookalike elsewhere whose formatting hid it).
	mdCount := strings.Count(page.Body, exact)
	shownCount := strings.Count(plainTextLead(page.Body), reWhitespace.ReplaceAllString(strings.TrimSpace(exact), " "))
	if mdCount != 1 || shownCount != 1 {
		msg := "the passage is no longer on the page as quoted; apply the change by hand"
		if mdCount > 1 || shownCount > 1 {
			msg = "the passage occurs more than once on the page; apply the change by hand"
		} else if mdCount == 1 {
			msg = "the passage spans formatting on the page; apply the change by hand"
		}
		return c, page, &apiErr{http.StatusConflict, "suggestion_conflict", msg}
	}
	body := strings.Replace(page.Body, exact, *c.Suggestion, 1)
	// A write that did not come through the live editor: ResetCollab makes open
	// editors re-seed from the new body instead of keeping a stale document.
	updated, ae := s.updatePageCore(ctx, u, k, page.ID, pageUpdateRequest{Body: &body, BaseVersion: &page.Version, ResetCollab: true}, k != nil)
	if ae != nil {
		return c, page, ae
	}
	if _, err := s.DB.ExecContext(ctx, `
		UPDATE comments
		   SET suggestion_applied_at = tela_now(), suggestion_applied_by = $1,
		       resolved = 1, resolved_at = COALESCE(resolved_at, tela_now()),
		       resolved_by = COALESCE(resolved_by, $1), updated_at = tela_now()
		 WHERE id = $2`, u.ID, id); err != nil {
		return c, updated, &apiErr{http.StatusInternalServerError, "internal", "mark suggestion applied failed"}
	}
	c, err := selectCommentByID(ctx, s.DB, id)
	if err != nil {
		return c, updated, &apiErr{http.StatusInternalServerError, "internal", "reload comment failed"}
	}
	return c, updated, nil
}
