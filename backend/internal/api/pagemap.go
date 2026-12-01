package api

import (
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"
)

// Surgical sub-document editing (T1): instead of an agent re-sending a whole page
// to change one part, get_page format:"map" returns just the heading outline, and
// patch_page edits ONE section by its heading path. Both rest on pageOutline, a
// fence-aware markdown section parser — a '#' inside a ``` block is not a heading.
// patch_page reassembles the body and writes it through the normal update path, so
// revisions / reindex / agreement / provenance all happen exactly as for any edit.

// A heading line, optionally inside a blockquote — `> ### Title` is how the
// authoring guide tells people to head a callout, and the "do this now" callout
// is often the most-edited block on a page, so it has to be patchable too.
var mapHeadingRE = regexp.MustCompile(`^((?:\s{0,3}>\s?)*)(#{1,6})\s+(.*\S)\s*$`)

// pageSection is one heading and the span of lines it governs: the heading line
// through the line before the next heading of the SAME OR HIGHER level — i.e. the
// whole section, subsections included. A quoted heading is additionally clamped
// to the end of its blockquote.
type pageSection struct {
	Level   int    `json:"level"`
	Heading string `json:"heading"`
	Path    string `json:"path"`              // "Parent > Child" breadcrumb — the patch_page target
	Preview string `json:"preview,omitempty"` // a short prose snippet of the section's own content
	InQuote bool   `json:"in_quote,omitempty"`

	headingLine int    // line index of the heading
	bodyStart   int    // first line after the heading
	end         int    // exclusive: next same-or-higher heading (or end of quote), or EOF
	quote       string // blockquote prefix of the heading line ("" outside a quote)
}

// isQuoteLine reports whether a line is still inside a blockquote.
func isQuoteLine(ln string) bool {
	return strings.HasPrefix(strings.TrimSpace(ln), ">")
}

// pageOutline parses a markdown body into its heading sections in document order,
// fence-aware. Line spans are half-open [headingLine,end).
func pageOutline(body string) []pageSection {
	lines := strings.Split(body, "\n")
	type hd struct {
		idx, level           int
		heading, path, quote string
	}
	var heads []hd
	var stack []string // heading text per level (index = level-1)
	inFence := false
	fenceTok := ""
	for i, ln := range lines {
		trimmed := strings.TrimSpace(ln)
		if strings.HasPrefix(trimmed, "```") || strings.HasPrefix(trimmed, "~~~") {
			tok := trimmed[:3]
			if !inFence {
				inFence, fenceTok = true, tok
			} else if tok == fenceTok {
				inFence = false
			}
			continue
		}
		if inFence {
			continue
		}
		m := mapHeadingRE.FindStringSubmatch(ln)
		if m == nil {
			continue
		}
		quote, level, title := m[1], len(m[2]), strings.TrimSpace(m[3])
		if len(stack) >= level {
			stack = stack[:level-1]
		} else {
			for len(stack) < level-1 {
				stack = append(stack, "")
			}
		}
		stack = append(stack, title)
		parts := make([]string, 0, len(stack))
		for _, s := range stack {
			if s != "" {
				parts = append(parts, s)
			}
		}
		heads = append(heads, hd{idx: i, level: level, heading: title, path: strings.Join(parts, " > "), quote: quote})
	}
	out := make([]pageSection, len(heads))
	for j, h := range heads {
		end := len(lines)
		for k := j + 1; k < len(heads); k++ {
			if heads[k].level <= h.level {
				end = heads[k].idx
				break
			}
		}
		// A heading inside a blockquote governs only the rest of that quote: the
		// first line that leaves it ends the section, whatever the heading levels
		// around it say.
		if h.quote != "" {
			for k := h.idx + 1; k < len(lines); k++ {
				if !isQuoteLine(lines[k]) {
					if k < end {
						end = k
					}
					break
				}
			}
		}
		// Preview spans only this section's OWN content — up to the very next
		// heading of any level — so a parent's preview isn't its whole subtree.
		ownEnd := end
		if j+1 < len(heads) && heads[j+1].idx < ownEnd {
			ownEnd = heads[j+1].idx
		}
		out[j] = pageSection{
			Level: h.level, Heading: h.heading, Path: h.path, InQuote: h.quote != "",
			headingLine: h.idx, bodyStart: h.idx + 1, end: end, quote: h.quote,
			Preview: sectionPreview(lines, h.idx+1, ownEnd),
		}
	}
	return out
}

var mdLinkRE = regexp.MustCompile(`\[([^\]]+)\]\([^)]*\)`)
var mdStripper = strings.NewReplacer("**", "", "__", "", "*", "", "`", "", "~~", "")

// sectionPreview builds a short, prose-ish snippet from a section's content lines
// (fence-aware), stripping the loudest markdown so an agent can tell what a
// section is about without reading the body. Clamped to ~140 runes.
func sectionPreview(lines []string, start, end int) string {
	const cap = 140
	var b strings.Builder
	inFence := false
	for i := start; i < end && i < len(lines); i++ {
		ln := strings.TrimSpace(lines[i])
		if strings.HasPrefix(ln, "```") || strings.HasPrefix(ln, "~~~") {
			inFence = !inFence
			continue
		}
		if inFence || ln == "" {
			continue
		}
		ln = strings.TrimLeft(ln, "#>-*+| \t")
		ln = mdLinkRE.ReplaceAllString(ln, "$1")
		ln = strings.TrimSpace(mdStripper.Replace(ln))
		if ln == "" {
			continue
		}
		if b.Len() > 0 {
			b.WriteByte(' ')
		}
		b.WriteString(ln)
		if len([]rune(b.String())) >= cap {
			break
		}
	}
	r := []rune(b.String())
	if len(r) > cap {
		return strings.TrimRight(string(r[:cap]), " ") + "…"
	}
	return string(r)
}

// matchSection resolves a patch target to a section: exact path, then exact
// heading text, then a path suffix ("Production" matches "Deploy > Production").
// nil when nothing matches.
func matchSection(sections []pageSection, target string) *pageSection {
	t := strings.ToLower(strings.TrimSpace(strings.TrimLeft(strings.TrimSpace(target), "#")))
	for i := range sections {
		if strings.ToLower(sections[i].Path) == t {
			return &sections[i]
		}
	}
	for i := range sections {
		if strings.ToLower(sections[i].Heading) == t {
			return &sections[i]
		}
	}
	for i := range sections {
		if strings.HasSuffix(strings.ToLower(sections[i].Path), "> "+t) {
			return &sections[i]
		}
	}
	return nil
}

func sectionPaths(sections []pageSection) string {
	ps := make([]string, len(sections))
	for i, s := range sections {
		ps[i] = s.Path
	}
	return strings.Join(ps, ", ")
}

// patchResult is one applied patch: the new body, the section it hit, and the
// sub-sections that went with it. Removed is what makes the destructive edge of
// `replace`/`delete` visible — a section spans its whole subtree, so replacing a
// `##` also drops every `###` under it. Silently, before this was reported.
type patchResult struct {
	Body    string
	Section *pageSection
	Removed []string // paths of nested sub-sections the op deleted
}

// applyPatch returns body with op applied at the section named by target. ops:
// append (after the section body), prepend (right under the heading), replace
// (swap the section body, heading kept), delete (remove heading + body). Content
// patched into a section that lives inside a blockquote (a callout heading) is
// re-prefixed so it stays in the quote instead of breaking out of it.
func applyPatch(body, target, op, content string) (patchResult, error) {
	sections := pageOutline(body)
	sec := matchSection(sections, target)
	if sec == nil {
		if len(sections) == 0 {
			return patchResult{}, fmt.Errorf("page has no headings to target; sections: (none)")
		}
		return patchResult{}, fmt.Errorf("section %q not found; sections: %s", target, sectionPaths(sections))
	}
	lines := strings.Split(body, "\n")
	add := strings.Split(strings.Trim(content, "\n"), "\n")
	blank := ""
	if sec.quote != "" {
		for i, ln := range add {
			add[i] = sec.quote + ln
		}
		blank = strings.TrimRight(sec.quote, " ")
	}

	var out []string
	switch op {
	case "append":
		out = append(out, lines[:sec.end]...)
		out = append(out, blank)
		out = append(out, add...)
		out = append(out, lines[sec.end:]...)
	case "prepend":
		out = append(out, lines[:sec.bodyStart]...)
		out = append(out, blank)
		out = append(out, add...)
		out = append(out, lines[sec.bodyStart:]...)
	case "replace":
		out = append(out, lines[:sec.bodyStart]...)
		out = append(out, blank)
		out = append(out, add...)
		out = append(out, blank)
		out = append(out, lines[sec.end:]...)
	case "delete":
		out = append(out, lines[:sec.headingLine]...)
		out = append(out, lines[sec.end:]...)
	default:
		return patchResult{}, fmt.Errorf("unknown operation %q (use append, prepend, replace, or delete)", op)
	}
	res := patchResult{Section: sec}
	if op == "replace" || op == "delete" {
		res.Removed = nestedPaths(sections, sec)
	}
	// Collapse any run of 3+ blank lines the splice may have introduced down to one.
	res.Body = collapseBlankRuns(strings.Join(out, "\n"))
	return res, nil
}

// nestedPaths lists the sub-sections that live inside sec's span — the ones an
// op over the whole section takes with it.
func nestedPaths(sections []pageSection, sec *pageSection) []string {
	var out []string
	for i := range sections {
		if s := &sections[i]; s.headingLine > sec.headingLine && s.headingLine < sec.end {
			out = append(out, s.Path)
		}
	}
	return out
}

var blankRunRE = regexp.MustCompile(`\n{3,}`)

func collapseBlankRuns(s string) string {
	return strings.Trim(blankRunRE.ReplaceAllString(s, "\n\n"), "\n") + "\n"
}

// textEdit is one find/replace in patch_page's `edits` mode: the same contract as
// a coding agent's own Edit tool (exact old text, unique unless ReplaceAll), so
// changing a sentence costs the sentence, not the section or the page.
type textEdit struct {
	OldText    string `json:"old_text" jsonschema:"exact text to find in the current body, copied from get_page (whitespace included). Must match exactly once unless replace_all; add neighbouring words to make it unique"`
	NewText    string `json:"new_text" jsonschema:"replacement text; empty deletes old_text"`
	ReplaceAll bool   `json:"replace_all,omitempty" jsonschema:"replace every occurrence instead of requiring exactly one"`
}

// applyTextEdits applies edits in order, each against the result of the last, and
// fails the whole batch on the first edit that doesn't match cleanly. It also
// returns, per edit, the byte span its replacement occupies in the final body,
// for the excerpt the tool hands back instead of the whole page.
func applyTextEdits(body string, edits []textEdit) (string, [][2]int, error) {
	var spans [][2]int
	for i, e := range edits {
		if e.OldText == "" {
			return "", nil, fmt.Errorf("edits[%d]: old_text is empty", i)
		}
		if e.OldText == e.NewText {
			return "", nil, fmt.Errorf("edits[%d]: old_text and new_text are identical", i)
		}
		n := strings.Count(body, e.OldText)
		switch {
		case n == 0:
			return "", nil, fmt.Errorf("edits[%d]: old_text not found in the page%s; copy it exactly from get_page", i, nearMissHint(body, e.OldText))
		case n > 1 && !e.ReplaceAll:
			return "", nil, fmt.Errorf("edits[%d]: old_text matches %d places; include more surrounding text so it matches one, or set replace_all", i, n)
		}
		off := strings.Index(body, e.OldText)
		delta := len(e.NewText) - len(e.OldText)
		for j := range spans {
			shift := delta * strings.Count(body[:spans[j][0]], e.OldText)
			spans[j][0] += shift
			spans[j][1] += shift
		}
		spans = append(spans, [2]int{off, off + len(e.NewText)})
		if e.ReplaceAll {
			body = strings.ReplaceAll(body, e.OldText, e.NewText)
		} else {
			body = strings.Replace(body, e.OldText, e.NewText, 1)
		}
	}
	return body, spans, nil
}

// nearMissHint names the likeliest cause of a miss: the text exists modulo
// whitespace (a re-wrapped line, a trimmed indent), the usual way a model's copy
// drifts from the source.
func nearMissHint(body, old string) string {
	squash := func(s string) string { return strings.Join(strings.Fields(s), " ") }
	if strings.Contains(squash(body), squash(old)) {
		return " (it does match if whitespace is ignored: check line breaks and indentation)"
	}
	return ""
}

// excerptAround returns the whole lines covering body[from:to] plus ctxLines on
// each side: enough for an agent to confirm an edit landed without the page.
func excerptAround(body string, from, to, ctxLines int) string {
	if from < 0 || to > len(body) || from > to {
		return ""
	}
	start := strings.LastIndexByte(body[:from], '\n') + 1
	for i := 0; i < ctxLines && start > 0; i++ {
		start = strings.LastIndexByte(body[:start-1], '\n') + 1
	}
	stop := to
	for i := 0; i <= ctxLines && stop < len(body); i++ {
		j := strings.IndexByte(body[stop:], '\n')
		if j < 0 {
			stop = len(body)
			break
		}
		stop += j + 1
	}
	return strings.TrimRight(body[start:stop], "\n")
}

const excerptCap = 1200

// capExcerpt bounds one patch_page excerpt: a section replace can be long, and
// the point of the excerpt is confirmation, not a second copy of the content.
func capExcerpt(s string) string {
	if len(s) <= excerptCap {
		return s
	}
	cut := excerptCap
	for cut > 0 && !utf8.RuneStart(s[cut]) {
		cut--
	}
	return s[:cut] + "\n…"
}

// sectionText is a section's full markdown (heading through its subtree), the
// unit get_page section:... returns.
func sectionText(body string, sec *pageSection) string {
	lines := strings.Split(body, "\n")
	return strings.TrimRight(strings.Join(lines[sec.headingLine:sec.end], "\n"), "\n")
}
