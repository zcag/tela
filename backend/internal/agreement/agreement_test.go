package agreement

import (
	"context"
	"fmt"
	"strings"
	"testing"

	"github.com/zcag/tela/backend/internal/testdb"
)

func TestParsePairVerdict(t *testing.T) {
	cases := []struct{ name, out, want string }{
		{"plain", "contradict|billing service port|9000|9443|two ports for one service", "contradict"},
		{"header echoed back", "verdict|contradict|port|9000|9443|two ports", "contradict"},
		{"preamble and a fence", "Here is my answer:\n```\nagree|auth backend|||same directory server\n```", "agree"},
		{"empty value fields", "neutral|queue setup|||different components", "neutral"},
		{"unreadable", "I could not compare these passages.", ""},
	}
	for _, c := range cases {
		if got := parsePairVerdict(c.out).Verdict; got != c.want {
			t.Errorf("%s: verdict = %q, want %q", c.name, got, c.want)
		}
	}

	v := parsePairVerdict("contradict|billing service port|9000|9443|two ports for one service")
	if v.ValueA != "9000" || v.ValueB != "9443" || v.Subject != "billing service port" {
		t.Fatalf("fields not split: %+v", v)
	}
	if want := "billing service port: 9000 vs 9443 \u2014 two ports for one service"; v.Reason() != want {
		t.Fatalf("Reason() = %q, want %q", v.Reason(), want)
	}
}

// The model is ordered to quote two conflicting values, so it produces a pair
// whether or not it has one. Each case here is a shape such a model produces.
func TestUnverifiedPair(t *testing.T) {
	const a = "Billing service on port 9000. ABC-123 stamped 2025-03-14T08:30:00Z. Scope: Pilot. A 4 node cluster."
	const b = "Billing service port 9443. Kickoff call on 2024-05-20. Scope: Extended pilot. A 6 node cluster."

	drop := []struct {
		name string
		v    pairVerdict
	}{
		{"no values quoted", pairVerdict{Subject: "port", ValueA: "", ValueB: "9443"}},
		{"same value both sides", pairVerdict{Subject: "date", ValueA: "2024-05-20", ValueB: "2024-05-20"}},
		{"same value, different wording", pairVerdict{Subject: "duration", ValueA: "three hours per day", ValueB: "three hours/day"}},
		{"a refinement, not a conflict", pairVerdict{Subject: "scope", ValueA: "Pilot", ValueB: "Extended pilot"}},
		{"value invented for A", pairVerdict{Subject: "port", ValueA: "9999", ValueB: "9443"}},
		{"value invented for B", pairVerdict{Subject: "port", ValueA: "9000", ValueB: "7777"}},
		{"a truncated value", pairVerdict{Subject: "timestamp", ValueA: "202", ValueB: "2025-03-14T08:30:00Z"}},
	}
	for _, c := range drop {
		if why := unverifiedPair(c.v, a, b); why == "" {
			t.Errorf("%s: should have been dropped, was kept: %+v", c.name, c.v)
		}
	}

	keep := []struct {
		name string
		v    pairVerdict
	}{
		{"two real values", pairVerdict{Subject: "billing service port", ValueA: "9000", ValueB: "9443"}},
		{"same words, different number", pairVerdict{Subject: "nodes", ValueA: "4 node cluster", ValueB: "6 node cluster"}},
		{"quoted long spans", pairVerdict{Subject: "date", ValueA: "ABC-123 stamped 2025-03-14T08:30:00Z", ValueB: "Kickoff call on 2024-05-20"}},
	}
	for _, c := range keep {
		if why := unverifiedPair(c.v, a, b); why != "" {
			t.Errorf("%s: should have been kept, dropped as %q", c.name, why)
		}
	}
}

func TestDisputesFor(t *testing.T) {
	d := testdb.New(t)
	ctx := context.Background()
	var spaceID int64
	if err := d.QueryRow(`INSERT INTO spaces (name, slug) VALUES ('s','s') RETURNING id`).Scan(&spaceID); err != nil {
		t.Fatalf("space: %v", err)
	}
	mk := func(title string) int64 {
		var id int64
		if err := d.QueryRow(`INSERT INTO pages (space_id, title, body) VALUES ($1,$2,'x') RETURNING id`, spaceID, title).Scan(&id); err != nil {
			t.Fatalf("page %s: %v", title, err)
		}
		return id
	}
	a, b, c := mk("A"), mk("B"), mk("C")
	// A has a clean dispute against B; C has a FAILED row (must be excluded).
	if _, err := d.Exec(`INSERT INTO page_agreement (page_id, src_hash, model, dispute, disputes, last_error)
		VALUES ($1,'h','m',1,$2,'')`, a, fmt.Sprintf(`[{"page_id":%d,"title":"B","reason":"port 1 vs 2"}]`, b)); err != nil {
		t.Fatalf("seed A: %v", err)
	}
	if _, err := d.Exec(`INSERT INTO page_agreement (page_id, src_hash, model, dispute, disputes, last_error)
		VALUES ($1,'','m',0,'[]','boom')`, c); err != nil {
		t.Fatalf("seed C: %v", err)
	}

	got, err := (&Service{db: d}).DisputesFor(ctx, []int64{a, b, c})
	if err != nil {
		t.Fatalf("DisputesFor: %v", err)
	}
	if len(got[a]) != 1 || got[a][0].PageID != b || got[a][0].Reason != "port 1 vs 2" {
		t.Fatalf("A's disputes = %+v, want one for B", got[a])
	}
	if _, ok := got[c]; ok {
		t.Errorf("failed row (last_error set) must be excluded, got %+v", got[c])
	}
	if _, ok := got[b]; ok {
		t.Errorf("B has no row, must be absent, got %+v", got[b])
	}
}

// A clamped excerpt must never end in a bare mid-token prefix: that is what made
// a page stating "...2025-03-14T08:30:00Z" near the budget read as stating "202",
// which the model then named as a conflicting value against a page saying the
// same thing.
func TestClampMarksTruncationAtLineBoundary(t *testing.T) {
	body := "Ledger registry\n\nABC-1234 stamped 2025-03-14T08:30:00Z, concluded NO WRITE.\n"
	got := clamp(body, 40) // lands mid-timestamp
	if strings.Contains(got, "2025-03-14T08") || strings.HasSuffix(strings.TrimSuffix(got, truncMarker), "202") {
		t.Fatalf("clamp kept a bisected value: %q", got)
	}
	if !strings.HasSuffix(got, truncMarker) {
		t.Fatalf("clamp did not mark the cut: %q", got)
	}
	if !strings.HasPrefix(got, "Ledger registry") {
		t.Fatalf("clamp dropped the head of the body: %q", got)
	}

	// A single line longer than the budget has no break to fall back to: hard cut,
	// still marked.
	long := clamp(strings.Repeat("x", 200), 50)
	if !strings.HasSuffix(long, truncMarker) {
		t.Fatalf("unbroken line lost its marker: %q", long)
	}
	if n := len([]rune(strings.TrimSuffix(long, truncMarker))); n != 50 {
		t.Fatalf("unbroken line cut to %d runes, want 50", n)
	}

	// Under budget: untouched, no marker.
	if got := clamp("short body", 500); got != "short body" {
		t.Fatalf("clamp altered an under-budget body: %q", got)
	}
}

// A field that identifies the page (a project code, a media id) is not a shared
// fact, and every page having its own is not a disagreement. The tell is one page
// raising the same subject against several neighbours with its own value constant.
func TestDropIdentityFields(t *testing.T) {
	mk := func(nb int64, subject, a, b string) candidate {
		v := pairVerdict{Subject: subject, ValueA: a, ValueB: b}
		return candidate{d: Dispute{PageID: nb, Title: "n", Reason: v.Reason()}, v: v}
	}
	got := dropIdentityFields([]candidate{
		// An identity field: one subject, my value fixed, three different theirs.
		mk(11, "Projekt-Nr", "ACME-2024-017", "ACME-2024-011"),
		mk(12, "Projekt-Nr", "ACME-2024-017", "ACME-2024-004"),
		mk(13, "Projekt-Nr", "ACME-2024-017", "ACME-2024-003"),
		// Two real conflicts from one page, under different subjects.
		mk(14, "invoice approver", "Alice A. Musterfrau-Weiß", "Bob Beispiel"),
		mk(15, "invoice reviewer", "Alice A. Musterfrau-Weiß", "Carol Example"),
		// One subject twice, but this page states a different value each time:
		// a real clash, not an identity.
		mk(16, "service port", "9001", "9002"),
		mk(17, "service port", "9002", "9003"),
	}, 1)
	kept := map[int64]bool{}
	for _, c := range got {
		kept[c.d.PageID] = true
	}
	for _, id := range []int64{11, 12, 13} {
		if kept[id] {
			t.Errorf("identity-field conflict against %d should have been dropped", id)
		}
	}
	for _, id := range []int64{14, 15, 16, 17} {
		if !kept[id] {
			t.Errorf("real conflict against %d should have been kept", id)
		}
	}
	if len(got) != 4 {
		t.Fatalf("kept %d conflicts, want 4", len(got))
	}
}

// Two values of the same KIND can still be values of two different FIELDS: a
// cursor against a watermark, a chapter count against a page count. Each case
// here is the kind of reason a model produces.
func TestNamesTwoFields(t *testing.T) {
	const a = "cursor 2025-03-14T21:54:00Z. 12-chapter guide. published 2021-06-15."
	const b = "watermark 2025-03-14T16:27:05Z. 40-page PDF. edited 2025-03-15T01:10:23.141Z."
	drop := []pairVerdict{
		{Subject: "effective cursor", ValueA: "2025-03-14T21:54:00Z", ValueB: "2025-03-14T16:27:05Z",
			Why: "same export job referenced with different timestamps for cursor and watermark"},
		{Subject: "guide/handout length", ValueA: "12-chapter guide", ValueB: "40-page PDF"},
		{Subject: "Item / release date", ValueA: "2021-06-15", ValueB: "2025-03-15T01:10:23.141Z"},
	}
	for _, v := range drop {
		if why := unverifiedPair(v, a, b); why == "" {
			t.Errorf("two fields should have been dropped: %+v", v)
		}
	}
	// One field, two values, including a why that counts "12 and 14".
	keep := pairVerdict{Subject: "guide chapter count", ValueA: "12-chapter guide", ValueB: "40-page PDF",
		Why: "same guide described as both 12 and 14 chapters"}
	if namesTwoFields(keep.Subject) || namesTwoFields(keep.Why) {
		t.Errorf("a single field with two values must survive: %+v", keep)
	}
}
