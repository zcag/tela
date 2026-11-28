package linear

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/zcag/tela/backend/internal/atlas/core"
)

// TestLinearLive runs the connector against the real Linear API. It needs a
// throwaway workspace: LINEAR_TEST_API_KEY, LINEAR_TEST_WORKSPACE
// (https://linear.app/<ws>) and LINEAR_TEST_TEAM (team key).
func TestLinearLive(t *testing.T) {
	key := os.Getenv("LINEAR_TEST_API_KEY")
	if key == "" {
		t.Skip("LINEAR_TEST_API_KEY not set")
	}
	src := core.Source{Type: core.SourceLinear, Location: os.Getenv("LINEAR_TEST_WORKSPACE"), Subpath: os.Getenv("LINEAR_TEST_TEAM"), Include: os.Getenv("LINEAR_TEST_PROJECTS"), SecretValue: key}
	c := New()
	ctx := context.Background()

	snap, err := c.Acquire(ctx, src, t.TempDir())
	if err != nil {
		t.Fatalf("acquire: %v", err)
	}
	if _, err := time.Parse(time.RFC3339, snap.Ref); err != nil {
		t.Fatalf("ref %q: %v", snap.Ref, err)
	}
	files, err := c.Inventory(ctx, snap, src)
	if err != nil || len(files) < 3 {
		t.Fatalf("inventory: %d files, %v", len(files), err)
	}
	spine, err := c.Spine(ctx, snap, files)
	if err != nil || len(spine) == 0 {
		t.Fatalf("spine: %d items, %v", len(spine), err)
	}
	for _, f := range []string{"schema.md", "status.md"} {
		b, _ := os.ReadFile(filepath.Join(snap.Dir, f))
		t.Logf("%s:\n%s", f, b)
	}
	if len(files) > 2 {
		b, _ := os.ReadFile(filepath.Join(snap.Dir, files[0].Path))
		t.Logf("%s:\n%s", files[0].Path, b)
	}
	t.Logf("ref=%s files=%d spine=%d", snap.Ref, len(files), len(spine))

	if ch, err := c.HasChanges(ctx, src, snap.Ref); err != nil || ch {
		t.Fatalf("HasChanges at ref = %v, %v", ch, err)
	}
	if ch, err := c.HasChanges(ctx, src, "2000-01-01T00:00:00Z"); err != nil || !ch {
		t.Fatalf("HasChanges since 2000 = %v, %v", ch, err)
	}
	cs, err := c.Delta(ctx, snap, src, "2000-01-01T00:00:00Z", snap.Ref)
	if err != nil || len(cs.Added) == 0 {
		t.Fatalf("delta since 2000: %+v, %v", cs, err)
	}
	cs, err = c.Delta(ctx, snap, src, snap.Ref, snap.Ref)
	if err != nil || len(cs.Added)+len(cs.Modified) != 0 {
		t.Fatalf("delta at ref: %+v, %v", cs, err)
	}
}
