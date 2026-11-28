// Package linear is the source connector for a Linear team, read over Linear's
// GraphQL API. It is a tracker source like jira: the acquired snapshot is
// issues/<ID>.md per issue plus schema.md and status.md in the shared
// source/tracker shape, so the engine documents it on the tracker path.
//
// src.Subpath is the team key (ENG); src.Include optionally narrows to a
// comma-separated list of project names; src.Location is the workspace URL
// (https://linear.app/<workspace>), used for citation links. The API key is the
// resolved secret (src.SecretValue). Linear projects play the role of Jira
// epics in status.md: each project's issues roll up into its progress line.
package linear

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/zcag/tela/backend/internal/atlas/core"
	"github.com/zcag/tela/backend/internal/atlas/source"
	"github.com/zcag/tela/backend/internal/atlas/source/tracker"
)

type Connector struct {
	endpoint string
}

func New() *Connector { return &Connector{endpoint: apiURL} }

// NewWithEndpoint points the connector at another GraphQL endpoint (tests).
func NewWithEndpoint(url string) *Connector { return &Connector{endpoint: url} }

func (*Connector) Type() string { return string(core.SourceLinear) }

func (c *Connector) clientFor(src core.Source) *client {
	return newClient(c.endpoint, src.SecretValue)
}

func teamKey(src core.Source) string {
	return strings.ToUpper(strings.Trim(src.Subpath, "/"))
}

func projectNames(src core.Source) []string {
	var out []string
	for _, p := range strings.Split(src.Include, ",") {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}

// scopeFilter is the IssueFilter for the source's team (and projects, when
// narrowed), optionally only issues updated after since.
func scopeFilter(src core.Source, since string) map[string]any {
	f := map[string]any{"team": map[string]any{"key": map[string]any{"eq": teamKey(src)}}}
	if ps := projectNames(src); len(ps) > 0 {
		f["project"] = map[string]any{"name": map[string]any{"in": ps}}
	}
	if since != "" {
		f["updatedAt"] = map[string]any{"gt": since}
	}
	return f
}

// Acquire renders the team's issues under workdir/linear, plus schema.md and
// status.md. Snapshot.Ref is the latest issue updatedAt (UTC RFC3339).
func (c *Connector) Acquire(ctx context.Context, src core.Source, workdir string) (source.Snapshot, error) {
	key := teamKey(src)
	if key == "" {
		return source.Snapshot{}, fmt.Errorf("linear: team key required (set source subpath)")
	}
	cl := c.clientFor(src)
	dir := filepath.Join(workdir, "linear")
	if err := os.MkdirAll(filepath.Join(dir, "issues"), 0o755); err != nil {
		return source.Snapshot{}, err
	}
	issues, err := cl.issues(ctx, scopeFilter(src, ""))
	if err != nil {
		return source.Snapshot{}, err
	}
	tm, err := cl.team(ctx, key)
	if err != nil {
		return source.Snapshot{}, err
	}

	latest := ""
	for _, is := range issues {
		if err := os.WriteFile(filepath.Join(dir, "issues", is.Identifier+".md"), []byte(renderIssue(is)), 0o644); err != nil {
			return source.Snapshot{}, err
		}
		if u := tracker.NormalizeRef(is.UpdatedAt); u > latest {
			latest = u
		}
	}
	if err := os.WriteFile(filepath.Join(dir, "schema.md"), []byte(renderSchema(tm, issues)), 0o644); err != nil {
		return source.Snapshot{}, err
	}
	st := tracker.ComputeStatus(trackerIssues(issues), time.Now().UTC())
	if err := os.WriteFile(filepath.Join(dir, "status.md"), []byte(tracker.RenderStatus("Linear Team "+key, st)), 0o644); err != nil {
		return source.Snapshot{}, err
	}
	if latest == "" {
		latest = time.Now().UTC().Format(time.RFC3339)
	}
	return source.Snapshot{Dir: dir, Ref: latest}, nil
}

func (c *Connector) Inventory(ctx context.Context, snap source.Snapshot, src core.Source) ([]core.File, error) {
	files, _, err := tracker.Inventory(ctx, snap, nil, nil)
	return files, err
}

func (*Connector) InventoryWithProgress(ctx context.Context, snap source.Snapshot, src core.Source, onScan func(tracked int), onUnit source.Progress) ([]core.File, source.InventoryReport, error) {
	return tracker.Inventory(ctx, snap, onScan, onUnit)
}

func (c *Connector) Spine(ctx context.Context, snap source.Snapshot, files []core.File) ([]core.SpineItem, error) {
	return tracker.Spine(ctx, snap, nil)
}

func (*Connector) SpineWithProgress(ctx context.Context, snap source.Snapshot, files []core.File, onUnit source.Progress) ([]core.SpineItem, error) {
	return tracker.Spine(ctx, snap, onUnit)
}

// Delta lists the issues updated after fromRef; those also created after it
// are Added. The ref is the issue clock, so toRef is unused.
func (c *Connector) Delta(ctx context.Context, snap source.Snapshot, src core.Source, fromRef, toRef string) (source.ChangeSet, error) {
	from := tracker.NormalizeRef(fromRef)
	issues, err := c.clientFor(src).issues(ctx, scopeFilter(src, from))
	if err != nil {
		return source.ChangeSet{}, err
	}
	var cs source.ChangeSet
	for _, is := range issues {
		if tracker.NormalizeRef(is.UpdatedAt) <= from {
			continue
		}
		path := "issues/" + is.Identifier + ".md"
		if tracker.NormalizeRef(is.CreatedAt) > from {
			cs.Added = append(cs.Added, path)
		} else {
			cs.Modified = append(cs.Modified, path)
		}
	}
	sort.Strings(cs.Added)
	sort.Strings(cs.Modified)
	return cs, nil
}

// HasChanges asks for one issue updated after fromRef and re-checks the instant
// in Go (UTC), so the ref's own boundary issue never reads as a change.
func (c *Connector) HasChanges(ctx context.Context, src core.Source, fromRef string) (bool, error) {
	if fromRef == "" {
		return true, nil
	}
	if teamKey(src) == "" {
		return false, fmt.Errorf("linear: team key required (set source subpath)")
	}
	from := tracker.NormalizeRef(fromRef)
	got, err := c.clientFor(src).probe(ctx, scopeFilter(src, from))
	if err != nil {
		return false, err
	}
	for _, is := range got {
		if tracker.NormalizeRef(is.UpdatedAt) > from {
			return true, nil
		}
	}
	return false, nil
}

// trackerIssues maps Linear issues onto the shared current-state model using
// Linear's workflow state types (closedState = done, started = in flight);
// blocked has no state type, so it is matched by name like Jira.
func trackerIssues(issues []issue) []tracker.Issue {
	out := make([]tracker.Issue, 0, len(issues))
	for _, is := range issues {
		blocked := tracker.MatchesAny(is.State.Name, tracker.BlockedStems)
		t := tracker.Issue{
			Key:      is.Identifier,
			Summary:  is.Title,
			Status:   is.State.Name,
			Done:     closedState(is.State.Type),
			Blocked:  blocked,
			InFlight: !blocked && is.State.Type == "started",
			Created:  is.CreatedAt,
			Updated:  is.UpdatedAt,
		}
		if is.Project != nil && is.Project.Name != "" {
			t.EpicKey, t.EpicSummary = is.Project.Name, is.Project.Name
		}
		out = append(out, t)
	}
	return out
}

// closedState reports a workflow state type that ends an issue.
func closedState(t string) bool {
	return t == "completed" || t == "canceled" || t == "duplicate"
}
