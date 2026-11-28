package tracker

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"github.com/zcag/tela/backend/internal/atlas/core"
	"github.com/zcag/tela/backend/internal/atlas/source"
)

// Section is one `## Title` list in schema.md.
type Section struct {
	Title string
	Items []string
}

// schemaKinds maps a schema.md heading to the spine kind its items become.
// Jira writes Issue Types / Components / Statuses / Custom Fields / Versions /
// Epics; Linear writes Labels / Statuses / Projects / Cycles.
var schemaKinds = map[string]struct {
	kind   core.SpineKind
	detail string
}{
	"Issue Types":   {core.KindExport, "issue type"},
	"Components":    {core.KindExport, "component"},
	"Labels":        {core.KindExport, "label"},
	"Statuses":      {core.KindConfig, "status"},
	"Custom Fields": {core.KindConfig, "custom field"},
	"Versions":      {core.KindConfig, "version"},
	"Cycles":        {core.KindConfig, "cycle"},
	"Epics":         {core.KindDBModel, "epic"},
	"Projects":      {core.KindDBModel, "project"},
}

// RenderSchema writes schema.md: a title, an intro line, then one list per
// section (Dash when empty). ParseSchemaSpine reads it back.
func RenderSchema(title, intro string, sections []Section) string {
	var b strings.Builder
	fmt.Fprintf(&b, "# %s %s Schema\n\n", title, Dash)
	b.WriteString(intro)
	b.WriteString("\n")
	for _, s := range sections {
		fmt.Fprintf(&b, "\n## %s\n\n", s.Title)
		if len(s.Items) == 0 {
			b.WriteString(Dash + "\n")
			continue
		}
		for _, it := range s.Items {
			if strings.TrimSpace(it) != "" {
				fmt.Fprintf(&b, "- %s\n", it)
			}
		}
	}
	return b.String()
}

// ParseSchemaSpine reads the surface back out of schema.md. Line numbers point
// into schema.md.
func ParseSchemaSpine(md string) []core.SpineItem {
	var items []core.SpineItem
	section := ""
	for i, ln := range strings.Split(md, "\n") {
		if h := strings.TrimPrefix(ln, "## "); h != ln {
			section = strings.TrimSpace(h)
			continue
		}
		name := strings.TrimSpace(strings.TrimPrefix(ln, "- "))
		if ln == name || name == "" {
			continue
		}
		k, ok := schemaKinds[section]
		if !ok {
			continue
		}
		items = append(items, core.SpineItem{Kind: k.kind, Name: name, File: "schema.md", Line: i + 1, Detail: k.detail})
	}
	return items
}

// ParseStatusSpine reads the current-state surface back out of status.md. Each
// `- status:<Name> (<n>) <Dash> ...` line under "## Current state" and each
// `- epic:<Key> (<pct>%) <Dash> ...` line under "## Epics & progress" becomes a
// KindState item named by the token before the dash: that token is what the
// progress page is asked to echo, so coverage (a literal Name match for
// non-route/export kinds) resolves against the prose.
func ParseStatusSpine(md string) []core.SpineItem {
	var items []core.SpineItem
	sep := " " + Dash + " "
	section := ""
	for i, ln := range strings.Split(md, "\n") {
		if h := strings.TrimPrefix(ln, "## "); h != ln {
			section = strings.TrimSpace(h)
			continue
		}
		item := strings.TrimSpace(strings.TrimPrefix(ln, "- "))
		if ln == item || item == "" {
			continue
		}
		name, detail := item, ""
		if k := strings.Index(item, sep); k >= 0 {
			name, detail = strings.TrimSpace(item[:k]), strings.TrimSpace(item[k+len(sep):])
		}
		var tag string
		switch {
		case section == "Current state" && strings.HasPrefix(name, "status:"):
			tag = "status"
		case section == "Epics & progress" && strings.HasPrefix(name, "epic:"):
			tag = "epic progress"
		default:
			continue
		}
		if detail != "" {
			tag += ": " + detail
		}
		items = append(items, core.SpineItem{Kind: core.KindState, Name: name, File: "status.md", Line: i + 1, Detail: tag})
	}
	return items
}

// Spine is the tracker spine: the schema surface plus the current-state
// surface. status.md may be absent in snapshots acquired before it existed.
func Spine(ctx context.Context, snap source.Snapshot, onUnit source.Progress) ([]core.SpineItem, error) {
	data, err := os.ReadFile(filepath.Join(snap.Dir, "schema.md"))
	if err != nil {
		return nil, fmt.Errorf("tracker spine: read schema.md: %w", err)
	}
	items := ParseSchemaSpine(core.SourceText(data))
	if sd, err := os.ReadFile(filepath.Join(snap.Dir, "status.md")); err == nil {
		items = append(items, ParseStatusSpine(core.SourceText(sd))...)
	}
	if onUnit != nil {
		for i := range items {
			if err := ctx.Err(); err != nil {
				return nil, err
			}
			onUnit(i+1, len(items))
		}
	}
	return dedupeSpine(items), nil
}

func dedupeSpine(items []core.SpineItem) []core.SpineItem {
	seen := map[string]bool{}
	out := items[:0]
	for _, it := range items {
		k := string(it.Kind) + "|" + it.Name
		if seen[k] {
			continue
		}
		seen[k] = true
		out = append(out, it)
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].Kind != out[j].Kind {
			return out[i].Kind < out[j].Kind
		}
		return out[i].Name < out[j].Name
	})
	return out
}

// Inventory walks the snapshot for *.md files and returns them as markdown
// units with snapshot-relative paths ("issues/KEY-1.md", "schema.md").
func Inventory(ctx context.Context, snap source.Snapshot, onScan func(tracked int), onUnit source.Progress) ([]core.File, source.InventoryReport, error) {
	var paths []string
	err := filepath.Walk(snap.Dir, func(p string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}
		if !info.IsDir() && strings.HasSuffix(p, ".md") {
			rel, _ := filepath.Rel(snap.Dir, p)
			paths = append(paths, rel)
		}
		return nil
	})
	if err != nil {
		return nil, source.InventoryReport{}, err
	}
	sort.Strings(paths)
	rep := source.InventoryReport{Tracked: len(paths)}
	if onScan != nil {
		onScan(len(paths))
	}
	var files []core.File
	for i, rel := range paths {
		if err := ctx.Err(); err != nil {
			return nil, source.InventoryReport{}, err
		}
		data, err := os.ReadFile(filepath.Join(snap.Dir, rel))
		if err != nil {
			continue
		}
		if len(strings.TrimSpace(string(data))) == 0 {
			rep.Empty++
			continue
		}
		files = append(files, core.File{
			Path:  rel,
			Lang:  core.LangMarkdown,
			Size:  len(data),
			Lines: strings.Count(string(data), "\n") + 1,
		})
		if onUnit != nil {
			onUnit(i+1, len(paths))
		}
	}
	if len(files) > 0 {
		rep.Langs = 1
	}
	return files, rep, nil
}
