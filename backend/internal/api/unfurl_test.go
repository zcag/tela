package api

import (
	"testing"
)

func TestExtractTitle(t *testing.T) {
	cases := []struct {
		name string
		html string
		want string
	}{
		{"basic", `<html><head><title>Hello World</title></head>`, "Hello World"},
		{"entities", `<title>Tom &amp; Jerry &lt;3</title>`, "Tom & Jerry <3"},
		{"whitespace", "<title>\n  spaced\t out  \n</title>", "spaced out"},
		{"attrs", `<title data-x="1">With Attrs</title>`, "With Attrs"},
		{"case-insensitive", `<TITLE>Caps</TITLE>`, "Caps"},
		{"none", `<html><head></head></html>`, ""},
	}
	for _, c := range cases {
		if got := extractTitle([]byte(c.html)); got != c.want {
			t.Errorf("%s: extractTitle = %q, want %q", c.name, got, c.want)
		}
	}
}
