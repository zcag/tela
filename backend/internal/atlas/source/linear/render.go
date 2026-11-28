package linear

import (
	"fmt"
	"sort"
	"strconv"
	"strings"

	"github.com/zcag/tela/backend/internal/atlas/source/tracker"
)

// renderIssue is one issue as markdown: title, a field list, the description
// (Linear stores it as markdown already) and the comments.
func renderIssue(is issue) string {
	var b strings.Builder
	fmt.Fprintf(&b, "# %s: %s\n\n", is.Identifier, is.Title)
	field := func(label, val string) {
		if strings.TrimSpace(val) != "" {
			fmt.Fprintf(&b, "- **%s:** %s\n", label, val)
		}
	}
	field("Status", is.State.Name)
	field("Priority", is.PriorityLabel)
	if is.Assignee != nil {
		field("Assignee", is.Assignee.Name)
	}
	if is.Creator != nil {
		field("Creator", is.Creator.Name)
	}
	labels := make([]string, 0, len(is.Labels.Nodes))
	for _, l := range is.Labels.Nodes {
		labels = append(labels, l.Name)
	}
	field("Labels", strings.Join(labels, ", "))
	if is.Project != nil {
		field("Project", is.Project.Name)
	}
	if is.Cycle != nil {
		cy := "Cycle " + strconv.Itoa(is.Cycle.Number)
		if is.Cycle.Name != "" {
			cy += " (" + is.Cycle.Name + ")"
		}
		field("Cycle", cy)
	}
	if is.Parent != nil {
		field("Parent", fmt.Sprintf("%s (%s)", is.Parent.Identifier, is.Parent.Title))
	}
	if is.Estimate != nil {
		field("Estimate", strconv.FormatFloat(*is.Estimate, 'f', -1, 64))
	}
	field("Created", is.CreatedAt)
	field("Updated", is.UpdatedAt)

	if d := strings.TrimSpace(is.Description); d != "" {
		b.WriteString("\n## Description\n\n")
		b.WriteString(d)
		b.WriteString("\n")
	}
	if len(is.Comments.Nodes) > 0 {
		b.WriteString("\n## Comments\n\n")
		for _, cm := range is.Comments.Nodes {
			author := "unknown"
			if cm.User != nil && cm.User.Name != "" {
				author = cm.User.Name
			}
			fmt.Fprintf(&b, "**%s** (%s):\n\n%s\n\n", author, cm.CreatedAt, strings.TrimSpace(cm.Body))
		}
	}
	return b.String()
}

// renderSchema lists the team's workflow states (in board order), its labels,
// and the projects that still have open issues in scope: a finished project is
// history, not surface the docs must cover.
func renderSchema(tm team, issues []issue) string {
	states := tm.States.Nodes
	sort.SliceStable(states, func(i, j int) bool { return states[i].Position < states[j].Position })
	statuses := make([]string, 0, len(states))
	for _, s := range states {
		statuses = append(statuses, s.Name)
	}
	labels := make([]string, 0, len(tm.Labels.Nodes))
	for _, l := range tm.Labels.Nodes {
		labels = append(labels, l.Name)
	}
	sort.Strings(labels)

	open := map[string]bool{}
	for _, is := range issues {
		if is.Project != nil && is.Project.Name != "" && is.State.Type != "completed" && is.State.Type != "canceled" {
			open[is.Project.Name] = true
		}
	}
	projects := make([]string, 0, len(open))
	for p := range open {
		projects = append(projects, p)
	}
	sort.Strings(projects)

	return tracker.RenderSchema("Linear Team "+tm.Key,
		"The deterministic surface inventory for this team: the workflow states, labels, "+
			"and active projects a complete knowledge base must cover.",
		[]tracker.Section{
			{Title: "Statuses", Items: statuses},
			{Title: "Labels", Items: labels},
			{Title: "Projects", Items: projects},
		})
}
