package pagemd

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
)

func jsonBag(t *testing.T, s string) map[string]any {
	t.Helper()
	var m map[string]any
	if err := json.Unmarshal([]byte(s), &m); err != nil {
		t.Fatal(err)
	}
	return m
}

func TestSourceRoundTrip(t *testing.T) {
	bags := []string{
		`{}`,
		`{"type":"Wiki","tags":["oss","wiki"],"resource":"https://example.com"}`,
		`{"views":1234567,"big":1000000,"ratio":0.5,"neg":-3,"huge":1234567890123456789,"on":true,"none":null}`,
		`{"sources":[{"id":1,"title":"A"},{"id":2,"nested":{"url":"x","list":[[1,2],[]]}}],"empty":{},"none":[]}`,
		`{"a":"yes","b":"2026-01-01","c":"0123","d":"1_000","e":"null","f":"~","g":"","h":"1e3","i":"0x1f","j":"on"}`,
		`{"a":"line one\nline two\n","b":"\n  lead","b2":"\t\nx","c":"trail \n\n","d":"---\nx: 1\n---","e":" pad ","f":"tab\there"}`,
		`{"a":"key: value","b":"# hash","c":"- dash","d":"\"quoted\" 'single'","e":"emoji 🙂 ş","f":"a\\b","g":"@x","h":"%x"}`,
		`{"with space":1,"true":2,"12":3,"a: b":4,"<<":"m","":"e","~":5,"-":6}`,
	}
	bodies := []string{
		"", "Hello\n", "\nleading blank", "\n\ntwo blanks", "# T\n\ntext\n\n---\n\nmore\n",
		"---\nprose under a divider\n", "---\n\nintro\n\n---\nmore", "---\n\n---\n", "---\n---\nx", "---\na: 1\n---\nx",
		"\n---\na: 1\n---\n", "--- \na: 1\n--- \n", "---", "---\n", "----\nx\n---\n", "---\n\nNote: hi\n\n---\n\nrest\n",
	}
	for _, bag := range bags {
		for _, body := range bodies {
			props := jsonBag(t, bag)
			text := EncodeSource(body, props)
			d, err := DecodeSource(text)
			if err != nil {
				t.Errorf("props %s body %q: %v\n%s", bag, body, err, text)
				continue
			}
			got, _ := json.Marshal(d.Props)
			want, _ := json.Marshal(props)
			if d.Body != body || string(got) != string(want) {
				t.Errorf("text:\n%s\nbody %q, want %q\nprops %s\nwant  %s", text, d.Body, body, got, want)
			}
		}
	}
}

func TestEncodeSource_PlainPageIsJustItsBody(t *testing.T) {
	if got := EncodeSource("# Hi\n", nil); got != "# Hi\n" {
		t.Fatalf("got %q", got)
	}
	want := "---\ntags:\n  - a\ntype: Wiki\nviews: 1234567\n---\n\nHi\n"
	if got := EncodeSource("Hi\n", jsonBag(t, `{"type":"Wiki","tags":["a"],"views":1234567}`)); got != want {
		t.Fatalf("got %q\nwant %q", got, want)
	}
}

func TestDecodeSource(t *testing.T) {
	cases := []struct {
		name, in, body string
		props          map[string]any
		reserved       []string
		bodyLine       int
	}{
		{"no block", "Hi\n", "Hi\n", map[string]any{}, nil, 0},
		{"no blank line needed", "---\na: x\n---\nHi", "Hi", map[string]any{"a": "x"}, nil, 3},
		{"separator dropped", "---\na: x\n---\n\nHi", "Hi", map[string]any{"a": "x"}, nil, 4},
		{"crlf", "---\r\na: x\r\n---\r\n\r\nHi", "Hi", map[string]any{"a": "x"}, nil, 4},
		{"emptied block", "---\n---\n\nHi\n\n---\n\nmore", "Hi\n\n---\n\nmore", map[string]any{}, nil, 3},
		{"blank lines above", "\n\n---\na: x\n---\nHi", "Hi", map[string]any{"a": "x"}, nil, 5},
		{"trailing spaces", "--- \na: x\n---  \nHi", "Hi", map[string]any{"a": "x"}, nil, 3},
		{"no text after", "---\na: x\n---", "", map[string]any{"a": "x"}, nil, 2},
		{"reserved", "---\nurl: y\nTitle: T\na: x\n---\nHi", "Hi", map[string]any{"a": "x"}, []string{"Title", "url"}, 5},
		{"nested reserved names are fine", "---\ns:\n  - id: a\n---\nHi", "Hi",
			map[string]any{"s": []any{map[string]any{"id": "a"}}}, nil, 4},
		{"divider", "---\n\nHi\n\n---\n", "---\n\nHi\n\n---\n", map[string]any{}, nil, 0},
	}
	for _, c := range cases {
		d, err := DecodeSource(c.in)
		if err != nil {
			t.Errorf("%s: %v", c.name, err)
			continue
		}
		want := SourceDoc{Body: c.body, Props: c.props, Reserved: c.reserved, BodyLine: c.bodyLine}
		if !reflect.DeepEqual(d, want) {
			t.Errorf("%s: got %+v, want %+v", c.name, d, want)
		}
	}
}

func TestDecodeSource_RefusesABrokenBlock(t *testing.T) {
	for in, want := range map[string]string{
		"---\na: x\nb: [1\n---\nHi":             "isn't valid YAML",
		"---\na: x\nb: y: z\n---\nHi":           "line 3",
		"---\na: x\na: y\n---\nHi":              "line 3: mapping key",
		"---\na: x\n\nHi there":                 "never closed",
		"---\na: x\n\nHi there: no\n- z\n---\n": "isn't valid YAML",
		"---\n- a\n- b\n---\nHi":                "`name: value`",
		"---\njust prose\n---\nHi":              "`name: value`",
		"---\na: .nan\n---\nHi":                 "can't be stored",
	} {
		if _, err := DecodeSource(in); err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("%q: err = %v, want it to mention %q", in, err, want)
		}
	}
}
