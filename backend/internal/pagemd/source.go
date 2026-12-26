package pagemd

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"regexp"
	"sort"
	"strings"
	"unicode"

	"gopkg.in/yaml.v3"
)

// The editor's Markdown view edits a page as one text: its props as a leading
// `---` block, then the body. Unlike Encode/Decode, which exchange FILES with
// other tools, this pair is an editing surface: the text is the page's whole
// state (no block means no props), and a block that doesn't parse is an error
// rather than prose, because treating it as prose would drop every property.

var (
	// sourceBlockRE matches a complete leading block. Group 1 is what precedes
	// the YAML, group 2 the YAML itself (empty or newline-terminated, so the
	// closing `---` is always a line of its own).
	sourceBlockRE = regexp.MustCompile(`(?s)\A(\x{FEFF}?(?:[ \t]*\r?\n)*---[ \t]*\r?\n)((?:.*?\r?\n)??)---[ \t]*(?:\r?\n|\z)`)
	// sourceOpenRE matches a `---` with text right under it: meant as a block
	// even when it doesn't parse. With a blank line under it, it's a divider.
	sourceOpenRE = regexp.MustCompile(`\A\x{FEFF}?(?:[ \t]*\r?\n)*---[ \t]*\r?\n[ \t]*\S`)
)

// SourceDoc is a decoded Markdown-view text.
type SourceDoc struct {
	Body  string
	Props map[string]any // never nil
	// Reserved lists the keys in the block that tela owns, as written, sorted.
	// They are not in Props.
	Reserved []string
	// BodyLine is how many lines of the text precede Body.
	BodyLine int
}

// EncodeSource renders the text the Markdown view edits. DecodeSource of the
// result gives back the same body and props.
func EncodeSource(body string, props map[string]any) string {
	if len(props) == 0 {
		if d, err := DecodeSource(body); err == nil && d.Body == body {
			return body
		}
		// The body itself starts like a block; an empty one keeps it a body.
		return "---\n---\n\n" + body
	}
	var b bytes.Buffer
	b.WriteString("---\n")
	enc := yaml.NewEncoder(&b)
	enc.SetIndent(2)
	_ = enc.Encode(yamlNode(props))
	_ = enc.Close()
	b.WriteString("---\n\n")
	b.WriteString(body)
	return b.String()
}

// DecodeSource splits a Markdown-view text into body and props. The error text
// is shown to the person editing.
func DecodeSource(text string) (SourceDoc, error) {
	prose := SourceDoc{Body: text, Props: map[string]any{}}
	meant := sourceOpenRE.MatchString(text)
	loc := sourceBlockRE.FindStringSubmatchIndex(text)
	if loc == nil {
		if meant {
			return SourceDoc{}, errors.New("The properties block at the top is never closed. " + sourceHint)
		}
		return prose, nil
	}

	// Padded with the lines above it, so YAML's line numbers are the text's.
	pad := strings.Repeat("\n", strings.Count(text[:loc[3]], "\n"))
	var v any
	if err := yaml.Unmarshal([]byte(pad+text[loc[4]:loc[5]]), &v); err != nil {
		if !meant {
			return prose, nil
		}
		return SourceDoc{}, fmt.Errorf("The properties block at the top isn't valid YAML (%s). %s", yamlReason(err), sourceHint)
	}
	props := map[string]any{}
	if v != nil {
		m, ok := jsonSafe(v).(map[string]any)
		if !ok {
			if !meant {
				return prose, nil
			}
			return SourceDoc{}, errors.New("The properties block at the top must be `name: value` lines. " + sourceHint)
		}
		props = m
	}
	if _, err := json.Marshal(props); err != nil {
		return SourceDoc{}, errors.New("The properties block at the top has a value that can't be stored, like .nan or .inf.")
	}

	d := SourceDoc{Props: props}
	for k := range props {
		if reservedKeys[strings.ToLower(k)] {
			d.Reserved = append(d.Reserved, k)
		}
	}
	sort.Strings(d.Reserved)
	FilterReserved(d.Props)

	// The blank line under the block separates, it isn't part of the body.
	rest := text[loc[1]:]
	d.Body = strings.TrimPrefix(rest, "\n")
	if crlf, ok := strings.CutPrefix(rest, "\r\n"); ok {
		d.Body = crlf
	}
	d.BodyLine = strings.Count(text[:len(text)-len(d.Body)], "\n")
	return d, nil
}

const sourceHint = "Fix it, or put a blank line under the first `---` if it's meant as a divider."

// yamlReason is yaml.v3's error on one line. Its line numbers can be one off.
func yamlReason(err error) string {
	msg := strings.TrimPrefix(strings.TrimPrefix(err.Error(), "yaml: "), "unmarshal errors:")
	msg = strings.Join(strings.Fields(msg), " ")
	if strings.HasPrefix(msg, "line ") {
		return "near " + msg
	}
	return msg
}

// yamlNode builds a JSON value's YAML by hand where yaml.v3's own encoding
// doesn't read back well: 1234567 as 1.234567e+06, a multi-line string that starts
// with whitespace, a "<<" key left unquoted. Encode has the same quirks and keeps them: fixing it
// there would change the bytes of already synced files.
func yamlNode(v any) *yaml.Node {
	n := &yaml.Node{}
	switch t := v.(type) {
	case map[string]any:
		n.Kind = yaml.MappingNode
		keys := make([]string, 0, len(t))
		for k := range t {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		for _, k := range keys {
			kn := yamlNode(k)
			if strings.Contains(k, "\n") {
				kn.Style = yaml.DoubleQuotedStyle
			}
			n.Content = append(n.Content, kn, yamlNode(t[k]))
		}
		if len(t) == 0 {
			n.Style = yaml.FlowStyle
		}
		return n
	case []any:
		n.Kind = yaml.SequenceNode
		for _, vv := range t {
			n.Content = append(n.Content, yamlNode(vv))
		}
		if len(t) == 0 {
			n.Style = yaml.FlowStyle
		}
		return n
	case string:
		if t == "<<" || strings.Contains(t, "\n") && strings.TrimLeftFunc(t, unicode.IsSpace) != t {
			return &yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Value: t, Style: yaml.DoubleQuotedStyle}
		}
	case float64:
		if t == math.Trunc(t) && math.Abs(t) < 1<<53 {
			v = int64(t)
		}
	}
	_ = n.Encode(v)
	return n
}
