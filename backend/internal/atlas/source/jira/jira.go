// Package jira is the source connector for Jira projects — the second source
// type, proving the source.Connector abstraction holds with zero edits to the
// shared chunk→publish pipeline. It mirrors git's shape (acquire materializes the
// source on disk, inventory enumerates units, spine extracts the surface, delta
// reports changes) but the "source" is a Jira project's issues + schema fetched
// over the REST API instead of a cloned repo.
//
// Auth is HTTP Basic base64(email:token): the token is the resolved secret
// (src.SecretValue), the email is src.SecretMeta["email"]. The base URL is
// src.Location (e.g. https://x.atlassian.net) and the project key is src.Subpath.
// The base URL is injectable (via New) so tests can point at an httptest server.
package jira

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

// Connector implements source.Connector for Jira projects. baseOverride, when
// set, replaces src.Location as the API base — tests inject an httptest URL here
// so no real Jira instance is needed.
type Connector struct {
	baseOverride string
}

// New returns a Jira source connector that talks to the source's own Location.
func New() *Connector { return &Connector{} }

// NewWithBase returns a connector whose API base is fixed to base, ignoring
// src.Location. Tests use it to target an httptest server.
func NewWithBase(base string) *Connector { return &Connector{baseOverride: base} }

func (*Connector) Type() string { return string(core.SourceJira) }

// clientFor builds an authed jiraClient for a source: base URL from the override
// or src.Location, Basic auth from the resolved secret (email in Meta, token in
// Value). A missing token still produces a client (public/anonymous Jira), the
// request just goes unauthenticated.
func (c *Connector) clientFor(src core.Source) *jiraClient {
	base := c.baseOverride
	if base == "" {
		base = src.Location
	}
	email := ""
	if src.SecretMeta != nil {
		email = src.SecretMeta["email"]
	}
	cl := newClient(base, email, src.SecretValue)
	if c.baseOverride == "" {
		cl.http = source.HTTPClient(30 * time.Second)
	}
	return cl
}

// projectKey returns the Jira project key for a source (its Subpath, uppercased).
func projectKey(src core.Source) string {
	return strings.ToUpper(strings.Trim(src.Subpath, "/"))
}

// Acquire fetches the project's issues + schema metadata over REST and renders
// them under workdir/jira: one <KEY-123>.md per issue and a schema.md describing
// the project's surface (issue types, statuses, components, versions, fields).
// Snapshot.Ref is the latest issue `updated` timestamp (RFC3339), so a later
// Delta can ask "what changed since this ref".
func (c *Connector) Acquire(ctx context.Context, src core.Source, workdir string) (source.Snapshot, error) {
	key := projectKey(src)
	if key == "" {
		return source.Snapshot{}, fmt.Errorf("jira: project key required (set source subpath)")
	}
	cl := c.clientFor(src)

	dir := filepath.Join(workdir, "jira")
	issuesDir := filepath.Join(dir, "issues")
	if err := os.MkdirAll(issuesDir, 0o755); err != nil {
		return source.Snapshot{}, err
	}

	issues, err := cl.searchAll(ctx, fmt.Sprintf("project=%s ORDER BY updated DESC", key))
	if err != nil {
		return source.Snapshot{}, err
	}

	latest := ""
	for _, is := range issues {
		body := renderIssue(is)
		if err := os.WriteFile(filepath.Join(issuesDir, is.Key+".md"), []byte(body), 0o644); err != nil {
			return source.Snapshot{}, err
		}
		if u := is.Fields.Updated; u > latest {
			latest = u
		}
	}

	meta, err := cl.projectMeta(ctx, key)
	if err != nil {
		return source.Snapshot{}, err
	}
	if err := os.WriteFile(filepath.Join(dir, "schema.md"), []byte(renderSchema(key, meta)), 0o644); err != nil {
		return source.Snapshot{}, err
	}

	// status.md captures the project's *current state* (status distribution, epic
	// progress, blocked/in-flight, recency) — what a tracker is actually about.
	// It's a real, citeable source: inventoried, chunked + embedded like any other
	// markdown, and its surface is must-cover via the spine.
	status := tracker.ComputeStatus(trackerIssues(issues), time.Now().UTC())
	if err := os.WriteFile(filepath.Join(dir, "status.md"), []byte(tracker.RenderStatus("Jira Project "+key, status)), 0o644); err != nil {
		return source.Snapshot{}, err
	}

	// Normalize the ref to RFC3339 so Delta's JQL comparison is stable. Fall back
	// to now if the project has no issues (empty project still acquires cleanly).
	ref := tracker.NormalizeRef(latest)
	if ref == "" {
		ref = time.Now().UTC().Format(time.RFC3339)
	}
	return source.Snapshot{Dir: dir, Ref: ref}, nil
}

// Inventory walks the acquired snapshot for *.md files and returns them as
// markdown core.File units (issues + schema.md). Paths are snapshot-relative so
// they read naturally downstream (e.g. "issues/KEY-1.md", "schema.md").
func (c *Connector) Inventory(ctx context.Context, snap source.Snapshot, src core.Source) ([]core.File, error) {
	files, _, err := c.InventoryWithProgress(ctx, snap, src, nil, nil)
	return files, err
}

// InventoryWithProgress is Inventory plus the optional scan-announce / per-file
// progress hooks and the skip report, implementing source.ProgressConnector so
// the engine drives the same progress UX as git.
func (*Connector) InventoryWithProgress(ctx context.Context, snap source.Snapshot, src core.Source, onScan func(tracked int), onUnit source.Progress) ([]core.File, source.InventoryReport, error) {
	return tracker.Inventory(ctx, snap, onScan, onUnit)
}

// Spine extracts the Jira surface — the must-cover checklist — from the fetched
// schema (schema.md). Issue types + components → KindExport; statuses + custom
// fields + versions → KindConfig; epics → KindDBModel. All items point at
// schema.md (the deterministic surface lives there), deduped + ordered.
func (c *Connector) Spine(ctx context.Context, snap source.Snapshot, files []core.File) ([]core.SpineItem, error) {
	return c.SpineWithProgress(ctx, snap, files, nil)
}

// SpineWithProgress is Spine plus a per-line progress tick, implementing
// source.ProgressConnector.
func (*Connector) SpineWithProgress(ctx context.Context, snap source.Snapshot, files []core.File, onUnit source.Progress) ([]core.SpineItem, error) {
	return tracker.Spine(ctx, snap, onUnit)
}

// Delta reports the in-scope issues that changed since fromRef using JQL
// `project=KEY AND updated >= <fromRef>`. Every changed issue is Modified;
// those whose `created` is also >= fromRef are classified Added (new since the
// baseline). Paths match Inventory's ("issues/KEY-123.md") so re-ingestion +
// publish-prune line up. toRef is unused (the ref is the issue clock, not a tree
// id) but kept for interface symmetry.
func (c *Connector) Delta(ctx context.Context, snap source.Snapshot, src core.Source, fromRef, toRef string) (source.ChangeSet, error) {
	key := projectKey(src)
	cl := c.clientFor(src)
	jql := fmt.Sprintf("project=%s AND updated >= %q", key, jqlTime(fromRef))
	issues, err := cl.searchAll(ctx, jql)
	if err != nil {
		return source.ChangeSet{}, err
	}
	var cs source.ChangeSet
	for _, is := range issues {
		// The JQL boundary is timezone-approximate (JQL reads the literal in the
		// instance zone), so it over-fetches; trim to issues actually updated AFTER
		// the ref via the UTC-normalized compare. This makes the changeset exact and
		// drops the ref's own boundary issue (updated == ref).
		if tracker.NormalizeRef(is.Fields.Updated) <= tracker.NormalizeRef(fromRef) {
			continue
		}
		path := "issues/" + is.Key + ".md"
		if is.Fields.Created != "" && tracker.NormalizeRef(is.Fields.Created) >= tracker.NormalizeRef(fromRef) {
			cs.Added = append(cs.Added, path)
		} else {
			cs.Modified = append(cs.Modified, path)
		}
	}
	sort.Strings(cs.Added)
	sort.Strings(cs.Modified)
	return cs, nil
}

// HasChanges cheaply probes whether any issue changed since fromRef via a single
// small `project=KEY AND updated >= <fromRef>` search (maxResults=1): if even one
// issue comes back, there's something to re-ingest. An empty fromRef (no
// baseline) is always "changed". No on-disk materialize — just one count query
// against the live API, authed from the resolved secret on src.
func (c *Connector) HasChanges(ctx context.Context, src core.Source, fromRef string) (bool, error) {
	if fromRef == "" {
		return true, nil
	}
	key := projectKey(src)
	if key == "" {
		return false, fmt.Errorf("jira: project key required (set source subpath)")
	}
	// Compare instants in Go, not via a JQL `updated >= <literal>` probe: JQL reads
	// datetime literals in the instance's timezone, but the ref is UTC, so the probe
	// landed UTC-offset hours early and the ref's own boundary issue re-matched
	// forever (perpetual false "stale"). Fetch the most-recently-updated issue and
	// compare normalized (UTC RFC3339, lexically sortable) timestamps instead.
	latest, err := c.clientFor(src).latestUpdated(ctx, fmt.Sprintf("project=%s ORDER BY updated DESC", key))
	if err != nil {
		return false, err
	}
	if latest == "" {
		return false, nil // no issues — nothing to be stale against
	}
	return tracker.NormalizeRef(latest) > tracker.NormalizeRef(fromRef), nil
}

// jqlTime formats a ref for a JQL `updated >=` comparison: Jira expects
// "yyyy-MM-dd HH:mm" (no seconds, space-separated, no zone), so we floor to the
// minute in UTC. Unparseable refs fall back to a date-only form.
func jqlTime(ref string) string {
	r := tracker.NormalizeRef(ref)
	if t, err := time.Parse(time.RFC3339, r); err == nil {
		return t.UTC().Format("2006-01-02 15:04")
	}
	if len(ref) >= 10 {
		return ref[:10]
	}
	return ref
}
