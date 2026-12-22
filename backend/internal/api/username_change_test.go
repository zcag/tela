package api

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"testing"

	"github.com/zcag/tela/backend/internal/auth"
	"github.com/zcag/tela/backend/internal/models"
)

func sendJSON(t *testing.T, c *http.Client, method, u, body string) (int, map[string]any) {
	t.Helper()
	req, _ := http.NewRequest(method, u, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	resp, err := c.Do(req)
	if err != nil {
		t.Fatalf("%s %s: %v", method, u, err)
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	out := map[string]any{}
	_ = json.Unmarshal(raw, &out)
	return resp.StatusCode, out
}

func TestUsernameChange_OldNameKeepsWorking(t *testing.T) {
	ts, d := newWiredServer(t)
	alice := seedUser(t, d, "alice", "alicepw12", false)
	blog := seedSpace(t, d, "Alice Blog", "alice-blog", alice)
	mustExec(t, d, `INSERT INTO pages (space_id, parent_id, title, body, position) VALUES ($1, NULL, 'Hello', 'b', 0)`, blog)
	mustExec(t, d, `UPDATE spaces SET visibility = 'public' WHERE id = $1`, blog)

	c := loginClient(t, ts, "alice", "alicepw12")
	status, out := sendJSON(t, c, http.MethodPatch, ts.URL+"/api/users/me/username", `{"username":" @Alice.L "}`)
	if status != http.StatusOK || out["username"] != "alice.l" {
		t.Fatalf("rename: status=%d body=%v", status, out)
	}

	if _, me := sendJSON(t, c, http.MethodGet, ts.URL+"/api/auth/me", ""); me["user"].(map[string]any)["username"] != "alice.l" {
		t.Fatalf("me after rename: %v", me)
	}
	if st, home := getByHandle(t, tsWrap{ts.URL}, "alice"); st != http.StatusOK || home.Handle != "alice.l" {
		t.Fatalf("old handle home: status=%d handle=%q, want 200 alice.l", st, home.Handle)
	}
	if st, sp := sendJSON(t, http.DefaultClient, http.MethodGet, ts.URL+"/api/public/by-handle/alice/spaces/alice-blog", ""); st != http.StatusOK ||
		sp["space"].(map[string]any)["owner_handle"] != "alice.l" {
		t.Fatalf("old handle space: status=%d body=%v", st, sp)
	}
	resp, err := http.Get(ts.URL + "/api/public/exists/alice/alice-blog")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("existence probe for the old handle: %d, want 204", resp.StatusCode)
	}
	loginClient(t, ts, "alice", "alicepw12")
	loginClient(t, ts, "alice.l", "alicepw12")

	if _, chk := sendJSON(t, c, http.MethodGet, ts.URL+"/api/users/me/username/check?username=alice-x", ""); chk["code"] != "username_change_too_soon" {
		t.Fatalf("check within a day of a change = %v, want username_change_too_soon", chk)
	}
	if st, out := sendJSON(t, c, http.MethodPatch, ts.URL+"/api/users/me/username", `{"username":"alice-x"}`); st != http.StatusTooManyRequests ||
		out["code"] != "username_change_too_soon" {
		t.Fatalf("second rename within a day: status=%d body=%v", st, out)
	}

	got, err := RenameUser(context.Background(), d, alice, "alice")
	if err != nil || got != "alice" {
		t.Fatalf("operator rename back to the old name: %q %v", got, err)
	}
	var aliases []string
	rows, _ := d.Query(`SELECT handle FROM username_aliases WHERE user_id = $1 ORDER BY handle`, alice)
	for rows.Next() {
		var h string
		_ = rows.Scan(&h)
		aliases = append(aliases, h)
	}
	rows.Close()
	if strings.Join(aliases, ",") != "alice.l" {
		t.Fatalf("aliases after taking the old name back = %v, want [alice.l]", aliases)
	}
}

func TestUsernameChange_Rejects(t *testing.T) {
	ts, d := newWiredServer(t)
	seedUser(t, d, "alice", "alicepw12", false)
	seedUser(t, d, "bob", "bobpw1234", false)
	carol := seedUser(t, d, "carol-old", "carolpw12", false)
	seedOrg(t, d, "Acme", "acme")
	if _, err := RenameUser(context.Background(), d, carol, "carol"); err != nil {
		t.Fatal(err)
	}

	c := loginClient(t, ts, "alice", "alicepw12")
	cases := []struct {
		name   string
		status int
		code   string
	}{
		{"bob", 409, "handle_taken"},
		{"BOB", 409, "handle_taken"},
		{"carol-old", 409, "handle_taken"},
		{"acme", 409, "handle_taken"},
		{"api", 409, "handle_reserved"},
		{"deleted_5", 409, "handle_reserved"},
		{"12345", 400, "invalid_username"},
		{"a", 400, "invalid_username"},
		{"-alice", 400, "invalid_username"},
		{"alice-", 400, "invalid_username"},
		{"has space", 400, "invalid_username"},
		{"çağrı", 400, "invalid_username"},
		{strings.Repeat("a", 40), 400, "invalid_username"},
	}
	for _, tc := range cases {
		st, out := sendJSON(t, c, http.MethodPatch, ts.URL+"/api/users/me/username", `{"username":"`+tc.name+`"}`)
		if st != tc.status || out["code"] != tc.code {
			t.Errorf("rename to %q: status=%d code=%v, want %d %s", tc.name, st, out["code"], tc.status, tc.code)
		}
		_, chk := sendJSON(t, c, http.MethodGet, ts.URL+"/api/users/me/username/check?username="+url.QueryEscape(tc.name), "")
		if chk["available"] != false || chk["code"] != tc.code {
			t.Errorf("check %q = %v, want unavailable %s", tc.name, chk, tc.code)
		}
	}
	if _, chk := sendJSON(t, c, http.MethodGet, ts.URL+"/api/users/me/username/check?username=alice", ""); chk["available"] != true {
		t.Errorf("own username should read as available: %v", chk)
	}
	if _, chk := sendJSON(t, c, http.MethodGet, ts.URL+"/api/users/me/username/check?username=free.name", ""); chk["available"] != true {
		t.Errorf("free name should be available: %v", chk)
	}
}

func TestUsernameChange_OldNameStaysReserved(t *testing.T) {
	ts, d := newWiredServer(t)
	alice := seedUser(t, d, "alice", "alicepw12", false)
	if _, err := RenameUser(context.Background(), d, alice, "alice2"); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()

	st, out := sendJSON(t, http.DefaultClient, http.MethodPost, ts.URL+"/api/auth/register",
		`{"email":"someone@example.test","username":"alice","password":"longenough1"}`)
	if st != http.StatusConflict || out["code"] != "handle_taken" {
		t.Errorf("signup with a former username: status=%d body=%v", st, out)
	}
	if ae := checkHandleAvailable(ctx, "ALICE", usernameTaken, d); ae == nil || ae.Code != "handle_taken" {
		t.Errorf("org slug equal to a former username must be refused, got %v", ae)
	}
	tx, err := d.BeginTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	if got, err := uniqueUsername(ctx, tx, "Alice", ""); err != nil || got != "alice-2" {
		t.Errorf("generated username for Alice = %q %v, want alice-2", got, err)
	}
	if got, err := uniqueUsername(ctx, tx, "Admin", ""); err != nil || got != "admin-2" {
		t.Errorf("generated username for a reserved word = %q %v, want admin-2", got, err)
	}
}

func TestUsernameChange_PollsMentionsAndDeletion(t *testing.T) {
	ts, d, srv := newWiredServerOnDiskWithSrv(t)
	alice := seedUser(t, d, "alice", "alicepw12", false)
	carol := seedUser(t, d, "carol", "carolpw12", false)
	space := seedSpace(t, d, "Team", "team", alice)
	seedMember(t, d, space, carol, "editor")
	var page int64
	body := ":::poll{id=\"lunch\"}\n### Lunch?\n\n- Pizza\n  - @alice\n- Sushi\n:::"
	if err := d.QueryRow(`INSERT INTO pages (space_id, parent_id, title, body, position) VALUES ($1, NULL, 'P', $2, 0) RETURNING id`,
		space, body).Scan(&page); err != nil {
		t.Fatal(err)
	}
	if _, err := RenameUser(context.Background(), d, alice, "alice2"); err != nil {
		t.Fatal(err)
	}

	c := loginClient(t, ts, "alice2", "alicepw12")
	_, res := sendJSON(t, c, http.MethodPost, ts.URL+"/api/users/resolve", `{"handles":["alice"]}`)
	users, _ := res["users"].([]any)
	if len(users) != 1 || users[0].(map[string]any)["handle"] != "alice" || int64(users[0].(map[string]any)["id"].(float64)) != alice {
		t.Fatalf("resolve of the former username = %v", res)
	}

	if st, out := sendJSON(t, c, http.MethodPost, ts.URL+"/api/pages/"+strconv.FormatInt(page, 10)+"/polls/lunch/vote", `{"choice":"Sushi"}`); st >= 300 {
		t.Fatalf("vote: %d %v", st, out)
	}
	var got string
	_ = d.QueryRow(`SELECT body FROM pages WHERE id = $1`, page).Scan(&got)
	if strings.Contains(got, "@alice\n") || strings.Count(got, "@alice2") != 1 || !strings.Contains(got, "- Sushi\n  - @alice2") {
		t.Fatalf("the vote cast as @alice should move to Sushi as @alice2:\n%s", got)
	}

	srv.notifyCommentMentions(context.Background(), &auth.User{ID: carol, Username: "carol"},
		models.Comment{ID: 1, PageID: page, AuthorID: carol, Body: "ping @alice"}, space, "P", 0)
	var n int
	_ = d.QueryRow(`SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND type = 'mention'`, alice).Scan(&n)
	if n != 1 {
		t.Fatalf("a mention of the former username should notify its owner, got %d", n)
	}

	if st, out := sendJSON(t, c, http.MethodDelete, ts.URL+"/api/users/me", ""); st >= 300 {
		t.Fatalf("delete account: %d %v", st, out)
	}
	_ = d.QueryRow(`SELECT COUNT(*) FROM username_aliases WHERE user_id = $1`, alice).Scan(&n)
	if n != 0 {
		t.Fatalf("deleting the account should drop its former usernames, %d left", n)
	}
}
