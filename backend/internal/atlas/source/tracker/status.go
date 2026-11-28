// Package tracker is the shared half of the issue-tracker connectors (jira,
// linear). A tracker source is acquired as issues/<KEY>.md per issue plus two
// generated files the engine's tracker path reads: schema.md (the surface: types,
// statuses, components, ...) and status.md (the current state: counts per
// status, epic progress, blocked / in flight, recency). Both are written as
// `## Heading` + `- item` lists so the spine is a pure function of the snapshot.
// Connectors only fetch and map; the files' shape and the spine live here.
package tracker

import (
	"fmt"
	"sort"
	"strings"
	"time"
)

// Dash (U+2014) separates a spine token from its detail on a list line, and
// stands for an empty section. Part of the file contract.
const Dash = "\xe2\x80\x94"

// Issue is the connector-neutral view of one issue that the current-state
// model needs. The connector classifies Done/Blocked/InFlight from its own
// status model, and names the epic (Jira parent epic, Linear project) it rolls
// up into.
type Issue struct {
	Key, Summary, Status string
	Done, Blocked        bool
	InFlight             bool
	IsEpic               bool
	EpicKey, EpicSummary string
	Created, Updated     string
}

// Status names are free-form, so blocked / in-flight / done are matched by
// stem, case-insensitively ("Done", "Closed", "Resolved"; "Blocked", "On Hold";
// "In Progress", "In Review", "QA").
var (
	DoneStems     = []string{"done", "closed", "resolved", "complete", "cancel", "won't"}
	BlockedStems  = []string{"block", "hold", "impede", "stuck", "wait"}
	InFlightStems = []string{"progress", "review", "qa", "test", "doing", "develop"}
)

func MatchesAny(name string, stems []string) bool {
	n := strings.ToLower(name)
	for _, s := range stems {
		if strings.Contains(n, s) {
			return true
		}
	}
	return false
}

// State is the computed current-state model for a project's issue set.
type State struct {
	total     int
	counts    []statusCount
	epics     []epicProgress
	blocked   []issueRef
	inFlight  []issueRef
	recent7   int
	recent30  int
	created7  int
	created30 int
}

type statusCount struct {
	name string
	n    int
}

type issueRef struct {
	key, summary, status string
}

type epicProgress struct {
	key, summary string
	done, total  int
	statuses     []statusCount
}

func (e epicProgress) pct() int {
	if e.total == 0 {
		return 0
	}
	return e.done * 100 / e.total
}

// ComputeStatus folds the issue set into the current-state model. now is
// injectable so recency is testable.
func ComputeStatus(issues []Issue, now time.Time) State {
	st := State{total: len(issues)}

	cnt := map[string]int{}
	for _, is := range issues {
		s := statusOf(is)
		cnt[s]++
		ref := issueRef{key: is.Key, summary: is.Summary, status: s}
		if is.Blocked {
			st.blocked = append(st.blocked, ref)
		} else if is.InFlight {
			st.inFlight = append(st.inFlight, ref)
		}
	}
	st.counts = sortedCounts(cnt)

	epicSummary := map[string]string{}
	children := map[string][]Issue{}
	for _, is := range issues {
		if is.IsEpic {
			epicSummary[is.Key] = is.Summary
		}
		if is.EpicKey != "" {
			children[is.EpicKey] = append(children[is.EpicKey], is)
			if _, ok := epicSummary[is.EpicKey]; !ok {
				epicSummary[is.EpicKey] = is.EpicSummary
			}
		}
	}
	keys := make([]string, 0, len(epicSummary))
	for k := range epicSummary {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, k := range keys {
		kids := children[k]
		ep := epicProgress{key: k, summary: epicSummary[k], total: len(kids)}
		sc := map[string]int{}
		for _, c := range kids {
			sc[strings.TrimSpace(c.Status)]++
			if c.Done {
				ep.done++
			}
		}
		ep.statuses = sortedCounts(sc)
		st.epics = append(st.epics, ep)
	}

	for _, is := range issues {
		if d, ok := daysSince(is.Updated, now); ok {
			if d <= 7 {
				st.recent7++
			}
			if d <= 30 {
				st.recent30++
			}
		}
		if d, ok := daysSince(is.Created, now); ok {
			if d <= 7 {
				st.created7++
			}
			if d <= 30 {
				st.created30++
			}
		}
	}

	sortRefs(st.blocked)
	sortRefs(st.inFlight)
	return st
}

func statusOf(is Issue) string {
	if s := strings.TrimSpace(is.Status); s != "" {
		return s
	}
	return "(no status)"
}

func sortedCounts(m map[string]int) []statusCount {
	out := make([]statusCount, 0, len(m))
	for k, v := range m {
		out = append(out, statusCount{k, v})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].n != out[j].n {
			return out[i].n > out[j].n
		}
		return out[i].name < out[j].name
	})
	return out
}

func sortRefs(rs []issueRef) {
	sort.Slice(rs, func(i, j int) bool { return rs[i].key < rs[j].key })
}

func daysSince(ts string, now time.Time) (int, bool) {
	t, err := time.Parse(time.RFC3339, NormalizeRef(ts))
	if err != nil {
		return 0, false
	}
	d := now.Sub(t).Hours() / 24
	if d < 0 {
		d = 0
	}
	return int(d), true
}

// RenderStatus writes status.md for a project titled title ("Jira Project ATL").
// The headings + `- Name <Dash> detail` list shape are the contract
// ParseStatusSpine reads back.
func RenderStatus(title string, st State) string {
	var b strings.Builder
	fmt.Fprintf(&b, "# %s %s Current State\n\n", title, Dash)
	fmt.Fprintf(&b, "A snapshot of where this project stands right now: %d issue(s) total, "+
		"how they distribute across statuses, how far each epic has progressed, what is "+
		"blocked or in flight, and what changed recently.\n", st.total)

	b.WriteString("\n## Current state\n\n")
	if len(st.counts) == 0 {
		b.WriteString(Dash + "\n")
	}
	for _, c := range st.counts {
		fmt.Fprintf(&b, "- status:%s (%d) %s %d issue(s) in %q\n", c.name, c.n, Dash, c.n, c.name)
	}

	b.WriteString("\n## Epics & progress\n\n")
	if len(st.epics) == 0 {
		b.WriteString(Dash + "\n")
	}
	for _, e := range st.epics {
		fmt.Fprintf(&b, "- epic:%s (%d%%) %s %s: %d of %d done", e.key, e.pct(), Dash, e.summary, e.done, e.total)
		if len(e.statuses) > 0 {
			fmt.Fprintf(&b, " [%s]", joinCounts(e.statuses))
		}
		b.WriteString("\n")
	}

	b.WriteString("\n## Blocked / in-flight\n\n")
	if len(st.blocked) == 0 && len(st.inFlight) == 0 {
		b.WriteString("Nothing blocked or in flight.\n")
	}
	for _, r := range st.blocked {
		fmt.Fprintf(&b, "- blocked: %s %s %s (%s)\n", r.key, Dash, r.summary, r.status)
	}
	for _, r := range st.inFlight {
		fmt.Fprintf(&b, "- in-flight: %s %s %s (%s)\n", r.key, Dash, r.summary, r.status)
	}

	b.WriteString("\n## Recent changes\n\n")
	fmt.Fprintf(&b, "- Updated in the last 7 days: %d; last 30 days: %d.\n", st.recent7, st.recent30)
	fmt.Fprintf(&b, "- Created in the last 7 days: %d; last 30 days: %d.\n", st.created7, st.created30)
	return b.String()
}

func joinCounts(cs []statusCount) string {
	parts := make([]string, len(cs))
	for i, c := range cs {
		parts[i] = fmt.Sprintf("%s %d", c.name, c.n)
	}
	return strings.Join(parts, ", ")
}

// NormalizeRef parses a tracker timestamp (RFC3339, or Jira's
// "2006-01-02T15:04:05.000-0700") and re-emits UTC RFC3339, so refs compare as
// plain strings. Unparseable input is returned unchanged.
func NormalizeRef(s string) string {
	if s == "" {
		return ""
	}
	for _, layout := range []string{time.RFC3339, "2006-01-02T15:04:05.000-0700", "2006-01-02T15:04:05.000Z0700"} {
		if t, err := time.Parse(layout, s); err == nil {
			return t.UTC().Format(time.RFC3339)
		}
	}
	return s
}
