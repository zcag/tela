package jira

import (
	"strings"

	"github.com/zcag/tela/backend/internal/atlas/source/tracker"
)

// trackerIssues maps Jira issues onto the shared current-state model: status
// buckets by stem, and an issue rolls up into its parent when that parent is
// an Epic.
func trackerIssues(issues []issue) []tracker.Issue {
	out := make([]tracker.Issue, 0, len(issues))
	for _, is := range issues {
		s := strings.TrimSpace(is.Fields.Status.Name)
		blocked := tracker.MatchesAny(s, tracker.BlockedStems)
		t := tracker.Issue{
			Key:      is.Key,
			Summary:  is.Fields.Summary,
			Status:   s,
			Done:     tracker.MatchesAny(s, tracker.DoneStems),
			Blocked:  blocked,
			InFlight: !blocked && tracker.MatchesAny(s, tracker.InFlightStems),
			IsEpic:   strings.EqualFold(is.Fields.IssueType.Name, "Epic"),
			Created:  is.Fields.Created,
			Updated:  is.Fields.Updated,
		}
		if p := is.Fields.Parent; p != nil && strings.EqualFold(p.Fields.IssueType.Name, "Epic") {
			t.EpicKey, t.EpicSummary = p.Key, p.Fields.Summary
		}
		out = append(out, t)
	}
	return out
}
