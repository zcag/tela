package api

import (
	"strings"
	"testing"
)

func TestAskUserPromptCarriesDirective(t *testing.T) {
	// The completeness directive is always appended (self-scoping), and the
	// excerpts + question are preserved verbatim so retrieval/citation are intact.
	p := askUserPrompt("EXCERPTS_HERE", "", "which topics are used?")
	for _, want := range []string{"EXCERPTS_HERE", "which topics are used?", "be exhaustive"} {
		if !strings.Contains(p, want) {
			t.Errorf("askUserPrompt missing %q in:\n%s", want, p)
		}
	}
}

func TestScoreAskCompleteness(t *testing.T) {
	c := AskCompletenessCase{
		Question:  "which topics are used, give a table",
		ExpectAll: []string{"orders-in", "orders-out", "audit-log", "  "}, // blank skipped
	}
	// orders-in: in answer (covered). orders-out: in grounding, absent from answer
	// (generation drop). audit-log: nowhere (retrieval gap).
	grounding := "The billing job reads orders-in and writes to orders-out."
	answer := "| Topic |\n| ORDERS-IN |" // case-insensitive match on orders-in only

	sc := scoreAskCompleteness(c, grounding, answer)
	if got := join(sc.Covered); got != "orders-in" {
		t.Errorf("covered = %q, want [orders-in]", got)
	}
	if got := join(sc.GenerationDrops); got != "orders-out" {
		t.Errorf("generation_drops = %q, want [orders-out]", got)
	}
	if got := join(sc.RetrievalGaps); got != "audit-log" {
		t.Errorf("retrieval_gaps = %q, want [audit-log]", got)
	}
	if sc.Coverage != 1.0/3.0 {
		t.Errorf("coverage = %v, want 1/3 (blank expectation must not count)", sc.Coverage)
	}
}

func TestScoreAskCompleteness_Leaks(t *testing.T) {
	// ExpectNone is the cross-project leak guard: "projectx" appears in the answer
	// (a leak), "projecty" does not. Coverage (over ExpectAll) is unaffected.
	c := AskCompletenessCase{
		Question:   "how does alpha deploy?",
		ExpectAll:  []string{"make deploy"},
		ExpectNone: []string{"projectx", "projecty"},
	}
	grounding := "Alpha ships with make deploy."
	answer := "Alpha ships with make deploy. Unrelated, projectx uses kubectl."

	sc := scoreAskCompleteness(c, grounding, answer)
	if got := join(sc.Leaks); got != "projectx" {
		t.Errorf("leaks = %q, want [projectx]", got)
	}
	if sc.Coverage != 1.0 {
		t.Errorf("coverage = %v, want 1.0 (expect_all fully covered)", sc.Coverage)
	}
}

func TestScoreAskCompleteness_LeakOnly(t *testing.T) {
	// A leak-only case (no expect_all) scores 1.0 coverage and is judged purely on
	// leaks, so a clean answer passes and a bleeding one is caught.
	c := AskCompletenessCase{Question: "how does alpha deploy?", ExpectNone: []string{"beta-secret"}}

	clean := scoreAskCompleteness(c, "grounding", "Alpha deploys via make deploy.")
	if clean.Coverage != 1.0 || len(clean.Leaks) != 0 {
		t.Errorf("clean leak-only case: coverage=%v leaks=%v, want 1.0 / none", clean.Coverage, clean.Leaks)
	}
	bleed := scoreAskCompleteness(c, "grounding", "Alpha deploys like beta-secret does.")
	if got := join(bleed.Leaks); got != "beta-secret" {
		t.Errorf("bleeding leak-only case: leaks=%q, want [beta-secret]", got)
	}
}

func join(xs []string) string {
	out := ""
	for i, x := range xs {
		if i > 0 {
			out += ","
		}
		out += x
	}
	return out
}
