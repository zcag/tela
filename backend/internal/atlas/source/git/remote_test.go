package git

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/zcag/tela/backend/internal/atlas/core"
)

func TestValidateRemote(t *testing.T) {
	ok := []struct{ loc, branch string }{
		{"https://github.com/acme/repo.git", ""},
		{"https://git.example.com:8443/acme/repo", "release/1.2"},
		{"https://github.com/acme/repo", "feature-x_y+z"},
	}
	for _, c := range ok {
		if err := ValidateRemote(c.loc, c.branch); err != nil {
			t.Errorf("ValidateRemote(%q, %q) = %v, want ok", c.loc, c.branch, err)
		}
	}
	bad := []struct{ loc, branch string }{
		{"--upload-pack=touch /tmp/x", ""},
		{"-u", ""},
		{"ext::sh -c touch% /tmp/x", ""},
		{"file:///etc", ""},
		{"/srv/repo", ""},
		{"./repo", ""},
		{"ssh://git@github.com/acme/repo.git", ""},
		{"git@github.com:acme/repo.git", ""},
		{"http://github.com/acme/repo.git", ""},
		{"https://github.com/acme/repo x", ""},
		{"https://", ""},
		{"https://github.com/acme/repo.git", "--upload-pack=touch /tmp/x"},
		{"https://github.com/acme/repo.git", "-b"},
		{"https://github.com/acme/repo.git", "a..b"},
		{"https://github.com/acme/repo.git", "main;id"},
	}
	for _, c := range bad {
		if err := ValidateRemote(c.loc, c.branch); err == nil {
			t.Errorf("ValidateRemote(%q, %q) accepted, want rejected", c.loc, c.branch)
		}
	}
}

func TestOptionInjectionDoesNotExecute(t *testing.T) {
	dir := t.TempDir()
	marker := filepath.Join(dir, "PWNED")
	payload := "--upload-pack=touch " + marker + "; false"
	cases := []core.Source{
		{Location: payload, Branch: "/"},
		{Location: "ext::sh -c touch% " + marker},
		{Location: "https://github.com/acme/repo.git", Branch: payload},
	}
	for _, src := range cases {
		if _, err := New().HasChanges(context.Background(), src, "deadbeef"); err == nil {
			t.Errorf("HasChanges(%q, %q) succeeded, want rejected", src.Location, src.Branch)
		}
		if _, err := New().Acquire(context.Background(), src, filepath.Join(dir, "work")); err == nil {
			t.Errorf("Acquire(%q, %q) succeeded, want rejected", src.Location, src.Branch)
		}
	}
	if _, err := os.Stat(marker); err == nil {
		t.Fatal("injected command ran")
	}
}

func TestRemoteRefusesInternalHosts(t *testing.T) {
	for _, loc := range []string{"https://127.0.0.1/acme/repo.git", "https://localhost:8443/acme/repo.git", "https://169.254.169.254/latest", "https://10.0.0.7/repo.git", "https://[::1]/repo.git"} {
		src := core.Source{Location: loc}
		if _, err := New().HasChanges(context.Background(), src, "deadbeef"); err == nil || !strings.Contains(err.Error(), "not publicly routable") {
			t.Errorf("HasChanges(%q) = %v, want refusal", loc, err)
		}
		if _, err := New().Acquire(context.Background(), src, t.TempDir()); err == nil || !strings.Contains(err.Error(), "not publicly routable") {
			t.Errorf("Acquire(%q) = %v, want refusal", loc, err)
		}
	}
}

func TestRemoteCmdPinsCheckedAddress(t *testing.T) {
	cmd, err := remoteCmd(context.Background(), core.Source{Location: "https://8.8.8.8:8443/acme/repo.git"}, "ls-remote")
	if err != nil {
		t.Fatal(err)
	}
	args := strings.Join(cmd.Args, " ")
	for _, want := range []string{"http.curloptResolve=8.8.8.8:8443:8.8.8.8", "http.followRedirects=false", "protocol.allow=never"} {
		if !strings.Contains(args, want) {
			t.Errorf("args %q missing %q", args, want)
		}
	}
}

func TestRemoteGitRefusesNonHTTPS(t *testing.T) {
	dir := t.TempDir()
	marker := filepath.Join(dir, "PWNED")
	for _, remote := range []string{"ext::sh -c touch% " + marker, "file://" + dir, "--upload-pack=touch " + marker} {
		if out, err := remoteGit(context.Background(), nil, "ls-remote", "--", remote).CombinedOutput(); err == nil {
			t.Errorf("git ls-remote %q succeeded: %s", remote, out)
		}
	}
	if _, err := os.Stat(marker); err == nil {
		t.Fatal("injected command ran")
	}
}
